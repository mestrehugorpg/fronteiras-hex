# Publicar uma versão

1. Atualize `version` e o número dentro de `download` no `module.json`.
2. Descreva as mudanças no `CHANGELOG.md`.
3. Se mudou `biblioteca/*.txt`, gere o compêndio de novo (veja o README). Feche o Foundry antes.
4. Rode os testes completos, com `FOUNDRY_APP` (veja o README). No GitHub, os testes de grade são pulados.
5. Envie o commit e depois a etiqueta da versão:

```
git push origin main
git tag v1.3.0
git push origin v1.3.0
```

A etiqueta inicia o fluxo `.github/workflows/publicar.yml`, que confere a versão, roda os testes, monta o `fronteiras-hex.zip` e cria a página da versão com o zip e o `module.json`. O Foundry de quem já instalou passa a oferecer a atualização.
