# Fixtures SM189 D1 (dado, não código)

Arquivos `.txt` aqui são **dados de teste sintéticos**. Nunca são importados, requeridos
nem executados. Os testes leem o conteúdo com `fs.readFileSync` e o tratam como texto.

- `blocked-firebase-sdk.txt`: amostra inerte de SDK bloqueado (controle negativo do scan).
- `process-kill-firebase-sdk.txt`: amostra com SDK bloqueado e chamada de encerramento de processo.
- `firebase-sdk-require.txt` / `process-kill.txt`: linhas isoladas usadas pelo teste de decisao do scan.
- `require-template.txt` / `import-template.txt`: moldes com `{{SPECIFIER}}` para o runner.

Motivo: substitui a montagem de literais por concatenação, que contornava o próprio scan
sem registro de exceção. A varredura normal continua aplicada aos arquivos `.js`.
