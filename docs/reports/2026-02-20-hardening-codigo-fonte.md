# Relatório - Hardening contra exposição de código-fonte

Data: 2026-02-20  
Assunto: headers de segurança e redução de superfície

## O que foi feito
- Desativado header `X-Powered-By`.
- CSP aplicada com fontes/JS permitidos necessários.
- `frame-ancestors` bloqueado.
- `referrer-policy` restritiva.
- Documentação atualizada.

## Arquivos alterados
- `src/app.js`
- `README.md`
- `docs/STATUS.md`
- `docs/plans/2026-02-20-hardening-codigo-fonte.md`
