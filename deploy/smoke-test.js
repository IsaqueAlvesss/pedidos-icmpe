// Executar no container com ADMIN_INITIAL_PASSWORD no ambiente. Não imprime a senha.
const assert = require('node:assert/strict');
async function main() {
  let cookie = '';
  async function request(url, options = {}) {
    const response = await fetch('http://127.0.0.1:3000' + url, {
      ...options, redirect: 'manual',
      headers: { 'x-forwarded-proto': 'https', cookie, ...options.headers }
    });
    const session = response.headers.getSetCookie().find(value => value.startsWith('icmpe.sid='));
    if (session) cookie = session.split(';')[0];
    return response;
  }
  let response = await request('/login');
  assert.equal(response.status, 200);
  const login = await response.text();
  const csrf = login.match(/name="_csrf" value="([^"]+)"/)[1];
  response = await request('/login', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ _csrf: csrf, username: 'admin', password: process.env.ADMIN_INITIAL_PASSWORD })
  });
  assert.equal(response.status, 302);
  assert.equal(response.headers.get('location'), '/admin/dashboard');
  for (const url of ['/admin/dashboard', '/admin/requests', '/admin/priorities', '/admin/churches', '/admin/reports', '/os/nova', '/os/acompanhar']) {
    response = await request(url);
    assert.equal(response.status, 200, url + ' falhou: ' + response.headers.get('location'));
    assert((await response.text()).includes('</html>'), url + ': HTML incompleto');
    console.log('OK ' + url);
  }
  response = await request('/admin/priorities/pdf?year=2027');
  assert.equal(response.status, 200);
  assert.equal(Buffer.from(await response.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');
  console.log('OK relatório de prioridades PDF');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
