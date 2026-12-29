"""First deployment only. Never log raw service descriptions, headers or credentials."""
import json
import os
import pathlib
import re
import subprocess
import tempfile
import time
from urllib.parse import urlsplit

import smoke

NAME = 'celluloid'
REGION = 'us-east-2'
ENV = os.environ


def require(condition, reason):
    if not condition:
        raise RuntimeError(reason)


def aws(action, *options):
    # Keep the CLI and plugin environment free of database and user secrets.
    safe = {k: v for k, v in ENV.items() if k in {
        'HOME', 'PATH', 'LANG', 'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY',
        'AWS_SESSION_TOKEN', 'AWS_REGION', 'AWS_DEFAULT_REGION', 'DOCKER_CONFIG'}}
    safe.update(AWS_PAGER='', AWS_MAX_ATTEMPTS='1')
    result = subprocess.run(['aws', 'lightsail', action, '--region', REGION, '--output', 'json',
                             *options], capture_output=True, env=safe, timeout=300)
    if result.returncode:
        code = re.search(rb'An error occurred \(([A-Za-z0-9.]+)\)', result.stderr)
        reason = code[1].decode() if code else 'check IAM, service state and runner prerequisites'
        raise RuntimeError(f'{action} failed ({reason}). Inspect Lightsail before any retry.')
    if action.startswith('get-'):
        return json.loads(result.stdout)


def service():
    services = aws('get-container-services')['containerServices']
    require(len(services) == 1, 'Expected only the dedicated Ohio pilot')
    s = services[0]
    require(s['containerServiceName'] == NAME and s['power'].lower() == 'micro'
            and s['scale'] == 1 and not s.get('isDisabled')
            and any(t.get('key') == 'Project' and t.get('value') == 'Celluloid'
                    for t in s.get('tags', [])), 'Wrong name, power, scale, enabled state or tag')
    host = urlsplit(s['url']).hostname or ''
    require(bool(re.fullmatch(r'celluloid\.[a-z0-9-]+\.us-east-2\.cs\.amazonlightsail\.com', host)),
            'Unexpected default domain')
    return s, host


def empty(s):
    require(s['state'] == 'READY' and not s.get('currentDeployment') and not s.get('nextDeployment'),
            'First deployment requires an empty Ready service. No overwrite allowed.')


def settings():
    for key in ['DB_APP_PASSWORD', 'DB_MIGRATION_PASSWORD', 'TMDB_READ_TOKEN',
                'PILOT_GATE', 'PILOT_ONE', 'PILOT_TWO', 'NEON_HOST']:
        require(ENV.get(key, '').strip() and ENV[key] == ENV[key].strip(), 'Missing or malformed ' + key)
    keys = [ENV[key] for key in ('PILOT_GATE', 'PILOT_ONE', 'PILOT_TWO')]
    require(all(re.fullmatch('[a-f0-9]{48}', key) for key in keys) and len(set(keys)) == 3,
            'Use three distinct 48-character lowercase hex pilot passwords')
    host = ENV['NEON_HOST']
    require(re.fullmatch(r'ep-[a-z0-9-]+\.(?:c-[0-9]+\.)?us-east-2\.aws\.neon\.tech', host) and '-pooler.' not in host,
            'Expected direct Neon Ohio hostname only')
    return {'SPRING_PROFILES_ACTIVE': 'prod,pilot', 'SPRING_FLYWAY_ENABLED': 'false',
            'DB_JDBC_URL': f'jdbc:postgresql://{host}:5432/neondb?sslmode=verify-full&sslfactory=org.postgresql.ssl.DefaultJavaSSLFactory',
            'DB_APP_PASSWORD': ENV['DB_APP_PASSWORD'], 'DB_MIGRATION_PASSWORD': 'disabled',
            'SMTP_HOST': 'mail.invalid', 'SMTP_USERNAME': 'disabled', 'SMTP_PASSWORD': 'disabled',
            'MAIL_FROM': 'pilot@example.invalid', 'TMDB_READ_TOKEN': ENV['TMDB_READ_TOKEN'],
            'PILOT_AUTH_SHA256': smoke.digest()}


def prepare(folder, url):
    # The JAR came from the very image that passed the container test.
    cp = f'{folder}/BOOT-INF/lib/*:{folder}/BOOT-INF/classes'
    env = {'PATH': ENV['PATH'], 'DB_JDBC_URL': url}
    for k in ('DB_APP_PASSWORD', 'DB_MIGRATION_PASSWORD', 'PILOT_ONE', 'PILOT_TWO'):
        env[k] = ENV[k]
    run = subprocess.run(['java', '-cp', cp, 'infrastructure/aws/pilot/Prepare.java'],
                         env=env, capture_output=True, timeout=135)
    require(run.returncode == 0, 'Database setup failed. Check TLS, direct host, roles, migrations and pilot account conflicts.')


def publish():
    label = 'r' + ENV['GITHUB_RUN_ID']
    aws('push-container-image', '--service-name', NAME, '--label', label,
        '--image', 'celluloid:local-check')
    for _ in range(10):
        images = aws('get-container-images', '--service-name', NAME)['containerImages']
        matches = [i['image'] for i in images if re.fullmatch(r':celluloid\.' + label + r'\.\d+', i['image'])]
        if len(matches) == 1:
            return matches[0]
        time.sleep(3)
    raise RuntimeError('Could not uniquely identify the pushed image. No deployment submitted.')


def start(image, values):
    payload = {'serviceName': NAME,
               'containers': {'app': {'image': image, 'environment': values, 'ports': {'8080': 'HTTP'}}},
               'publicEndpoint': {'containerName': 'app', 'containerPort': 8080,
                                  'healthCheck': {'path': '/actuator/health/liveness',
                                                  'successCodes': '200', 'intervalSeconds': 15,
                                                  'timeoutSeconds': 5, 'healthyThreshold': 2,
                                                  'unhealthyThreshold': 10}}}
    with tempfile.NamedTemporaryFile(mode='w', suffix='.json') as file:
        json.dump(payload, file)
        file.flush()
        aws('create-container-service-deployment', '--cli-input-json', 'file://' + file.name,
            '--query', 'containerService.state')


def main():
    s, host = service()
    if ENV['OPERATION'] == 'deploy':
        empty(s)
        values = settings()
        print('Verified empty tagged Ohio Micro service. Publishing tested image.', flush=True)
        image = publish()
        print('Preparing the pilot database.', flush=True)
        prepare(ENV['PILOT_CLASSES'], values['DB_JDBC_URL'])
        latest, domain = service()
        require(domain == host and latest['arn'] == s['arn'], 'Service changed')
        empty(latest)
        start(image, values)
        print('Deployment requested. Waiting for the exact image to become active.', flush=True)
        for _ in range(60):
            time.sleep(10)
            current, domain = service()
            require(current['arn'] == s['arn'] and domain == host, 'Service changed')
            deployment = current.get('currentDeployment') or {}
            if current['state'] == 'RUNNING' and deployment.get('state') == 'ACTIVE':
                require(deployment['containers']['app']['image'] == image, 'Unexpected active image')
                break
            if (current.get('nextDeployment') or {}).get('state') == 'FAILED':
                raise RuntimeError('Deployment failed. Inspect Lightsail logs privately.')
        else:
            raise RuntimeError('Activation timed out. Check AWS before doing anything else.')
    else:
        require(ENV['OPERATION'] == 'smoke' and s['state'] == 'RUNNING', 'No running service')
        image = s['currentDeployment']['containers']['app']['image']
    smoke.check(host)
    with pathlib.Path(ENV['GITHUB_STEP_SUMMARY']).open('a') as out:
        out.write(f'### Restricted pilot passed\nOhio · {image} · HTTPS and diary isolation verified.\n')


if __name__ == '__main__':
    main()
