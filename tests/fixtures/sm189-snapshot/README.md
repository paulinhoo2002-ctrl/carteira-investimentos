# Fixtures SM189 snapshot (dado, não código)

`scanner-sources.json` guarda amostras sintéticas do scanner de `snapshot-sanitizer.test.js`.
Cada chave é lida por `FX['<chave>']` e gravada como arquivo temporário pelo próprio teste.
Os textos são os mesmos que antes eram montados com `__FIXTURE_REQUIRE__(` e `__FIXTURE_IMPORT__(`;
o teste já não substitui placeholders em tempo de escrita.

Os arquivos gravados são lidos pelo scanner como código de amostra. Nenhum é importado ou executado
pelo repositório.
