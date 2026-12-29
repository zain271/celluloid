import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import deploy


class PilotTests(unittest.TestCase):
    def setUp(self):
        env = patch.dict(os.environ, {
            'PILOT_GATE': 'a'*48, 'PILOT_ONE': 'b'*48, 'PILOT_TWO': 'c'*48,
            'DB_APP_PASSWORD': 'app-test', 'DB_MIGRATION_PASSWORD': 'migration-test',
            'TMDB_READ_TOKEN': 'tmdb-test', 'NEON_HOST': 'ep-example.c-10.us-east-2.aws.neon.tech',
            'GITHUB_RUN_ID': '123', 'OPERATION': 'deploy'})
        env.start()
        self.addCleanup(env.stop)
        self.service = dict(containerServiceName='celluloid', arn='sample', power='micro',
                            scale=1, state='READY', tags=[dict(key='Project',value='Celluloid')],
                            url='https://celluloid.test.us-east-2.cs.amazonlightsail.com/')

    def test_no_writes_to_wrong_or_busy_target(self):
        cases = [dict(state='RUNNING'),dict(tags=[]),dict(scale=2),dict(isDisabled=True),
                 dict(containerServiceName='other'),dict(power='nano'),dict(currentDeployment={'version': 1}),
                 dict(nextDeployment={'version': 2}),dict(url='https://celluloid.example.org')]
        for update in cases:
            with patch.object(deploy, 'aws', return_value={'containerServices':[self.service | update]}) as api:
                with self.assertRaises(RuntimeError):
                    deploy.main()
                api.assert_called_once_with('get-container-services')

    def test_invalid_settings(self):
        for host in ('ep-demo-pooler.c-10.us-east-2.aws.neon.tech', 'host/path', 'ep-abc.us-west-1.aws.neon.tech'):
            with patch.dict(os.environ, NEON_HOST=host), self.assertRaises(RuntimeError):
                deploy.settings()
        with patch.dict(os.environ, PILOT_TWO='b'*48), self.assertRaises(RuntimeError):
            deploy.settings()

    def test_minimal_runtime(self):
        def inspect(action, flag, location, *args):
            self.assertEqual(action, 'create-container-service-deployment')
            path = Path(location.removeprefix('file://'))
            self.assertEqual(path.stat().st_mode & 0o077, 0)
            payload = json.loads(path.read_text())
            self.assertEqual(payload['publicEndpoint']['healthCheck']['path'], '/actuator/health/liveness')
            values = payload['containers']['app']['environment']
            self.assertIn('sslmode=verify-full',values['DB_JDBC_URL'])
            self.assertEqual(values['SPRING_PROFILES_ACTIVE'],'prod,pilot')
            self.assertEqual(values['SPRING_FLYWAY_ENABLED'],'false')
            for name in ('DB_MIGRATION_PASSWORD','PILOT_ONE','PILOT_TWO','PILOT_GATE'):
                self.assertNotIn(os.environ[name], path.read_text())
        with patch.object(deploy,'aws',side_effect=inspect) as api:
            deploy.start(':celluloid.r123.1',deploy.settings())
        self.assertFalse(Path(api.call_args.args[2].removeprefix('file://')).exists())

    def test_exact_image(self):
        result = {'containerImages':[{'image': ':celluloid.r123.4'}, {'image': ':celluloid.r1234.7'}]}
        with patch.object(deploy,'aws',side_effect=[None,result]):
            self.assertEqual(deploy.publish(), ':celluloid.r123.4')


    def test_first_deployment_checks_active_image(self):
        image = ':celluloid.r123.1'
        actions = []

        def api(name, *args):
            actions.append(name)
            if name == 'get-container-services':
                return {'containerServices': [self.service]}
            if name == 'get-container-images':
                return {'containerImages': [{'image':image}]}
            if name == 'create-container-service-deployment':
                payload = json.loads(Path(args[1].removeprefix('file://')).read_text())
                self.service.update(state='RUNNING', currentDeployment={
                    'state':'ACTIVE', 'containers':payload['containers']})

        with (tempfile.TemporaryDirectory() as folder,
              patch.dict(os.environ, PILOT_CLASSES=folder, GITHUB_STEP_SUMMARY=folder+'/summary'),
              patch.object(deploy, 'aws', side_effect=api),
              patch.object(deploy, 'prepare') as prepare,
              patch('builtins.print'),
              patch.object(deploy.smoke, 'check') as smoke,
              patch.object(deploy.time, 'sleep')):
            deploy.main()
            prepare.assert_called_once()
            smoke.assert_called_once_with('celluloid.test.us-east-2.cs.amazonlightsail.com')
            self.assertEqual(actions.count('create-container-service-deployment'), 1)

if __name__ == '__main__':
    unittest.main()
