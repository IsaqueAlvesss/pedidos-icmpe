# Plano - Hardening contra exposição de código-fonte

Data: 2026-02-20  
Assunto: medidas de segurança para reduzir exposição de código

## Objetivo
Aplicar medidas realistas de segurança para reduzir exposição e enumerar superfícies no front-end, sabendo que o HTML/JS sempre pode ser visto no navegador.

## Passos
1. Ajustar headers de segurança (CSP, frame-ancestors, referrer-policy, etc.).
2. Desabilitar `X-Powered-By`.
3. Documentar limitações e recomendações.
4. Registrar relatório.

## Critérios de aceite
- App funciona normalmente.
- Headers de segurança presentes.
- Documentação atualizada.
