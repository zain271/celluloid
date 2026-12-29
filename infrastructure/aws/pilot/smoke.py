"""Use a fresh connection per request, with no redirects or response bodies in logs."""
import base64
import datetime
import hashlib
import http.client
import http.cookies
import json
import os
import uuid


def auth():
    pair = ('pilot:' + os.environ['PILOT_GATE']).encode('ascii')
    return 'Basic ' + base64.b64encode(pair).decode('ascii')


def digest():
    return hashlib.sha256(auth().encode('ascii')).hexdigest()


class Browser:
    def __init__(self, host, gated=True):
        self.host = host
        self.headers = {'Authorization': auth()} if gated else {}

    def call(self, path, status=200, body=None, method=None, **extra):
        verb = method or ('GET' if body is None else 'POST')
        local = self.host == '127.0.0.1:8080'
        conn = (http.client.HTTPConnection if local else http.client.HTTPSConnection)(self.host, timeout=25)
        headers = dict(self.headers, **extra)
        if verb != 'GET':
            headers['X-CSRF-TOKEN'] = self.call('/api/v1/session/csrf')['token']
            headers.update(self.headers)
            headers['Content-Type'] = 'application/json'
        try:
            conn.request(verb, path, None if body is None else json.dumps(body), headers)
            response = conn.getresponse()
            raw = response.read()
            if response.status != status:
                raise RuntimeError(f'{verb} {path} expected {status}, got {response.status}')
            for name, value in response.getheaders():
                if name.lower() == 'set-cookie':
                    jar = http.cookies.SimpleCookie(value)
                    if 'JSESSIONID' in jar:
                        item = jar['JSESSIONID']
                        if not (item['secure'] and item['httponly'] and item['samesite'].lower() == 'lax'):
                            raise RuntimeError('Unsafe session cookie')
                        self.headers['Cookie'] = 'JSESSIONID=' + item.value
            if status == 200 and path in ('/', '/diary'):
                if b'id="root"' not in raw:
                    raise RuntimeError('Missing UI')
            elif raw and 200 <= status < 300:
                return json.loads(raw)
        finally:
            conn.close()

    def login(self, handle):
        member = self.call('/api/v1/session', body={'email': handle + '@example.invalid',
                                                   'password': os.environ[handle.upper()]})
        if member['handle'] != handle:
            raise RuntimeError('Unexpected account')


def check(host):
    outside = Browser(host, False)
    outside.call('/', 401)
    outside.call('/api/v1/session/csrf', 401)
    outside.headers['Authorization'] = 'Basic aW52YWxpZA=='
    outside.call('/diary', 401)
    guest, owner, other = [Browser(host) for _ in range(3)]
    guest.call('/')
    guest.call('/diary')
    if guest.call('/actuator/health/readiness')['status'] != 'UP':
        raise RuntimeError('Database unavailable')
    for suffix in ('', '/code'):
        guest.call('/api/v1/registration' + suffix, 401, {})
    owner.login('pilot_one')
    owner.call('/api/v1/registration/code', 403, {})
    other.login('pilot_two')
    path = '/api/v1/viewings'
    film = 70002 if host == '127.0.0.1:8080' else 438631
    owner.call('/api/v1/films/' + str(film))
    entry = owner.call(path, 201, {'tmdbId': film, 'watchedOn': datetime.date.today().isoformat(),
                                 'score': 8.9}, **{'Idempotency-Key': str(uuid.uuid4())})
    item = path + '/' + entry['id']
    try:
        if owner.call(item)['score'] != 8.9:
            raise RuntimeError('Initial score mismatch')
        guest.call(item, 401)
        other.call(item, 404)
        other.call(item, 404, {'score': 1}, 'PATCH')
        owner.call(item, 200, {'score': 9.1}, 'PATCH', **{'X-Previous-Score-Tenths': '89'})
        if owner.call(item)['score'] != 9.1:
            raise RuntimeError('Edit failed')
        parts = {'impact': 9, 'story': 8}
        owner.call(item, 200, {'aspects': parts}, 'PATCH', **{'X-Previous-Score-Tenths': '91'})
        stored = owner.call(item)
        if stored['score'] != 8.6 or stored['aspects'] != parts:
            raise RuntimeError('Breakdown mismatch')
    finally:
        owner.call(item, 204, method='DELETE')
    owner.call(item, 404)
    print('PASS: pilot gate, registration block, DB, cookies, UI, film, isolation, edit, breakdown and cleanup.')


if __name__ == '__main__':
    check('127.0.0.1:8080')
