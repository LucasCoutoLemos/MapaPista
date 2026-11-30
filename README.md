# MapaPista

Estúdio visual técnico **100% offline-first (PWA)** para criar, editar, auditar, conferir em campo e exportar **Mapas de Pista de Postos de Combustíveis** (diagrama de tanques subterrâneos, ilhas, bombas, bicos e códigos hexa do concentrador).

## Funcionalidades Principais

- **Canvas Técnico 2D Interativo:** Pan, zoom no cursor, snap-to-grid (`10px`), seleção múltipla (`Shift + Clique` ou caixa de seleção), trava de elementos (`L`), alinhamento/distribuição e rotação (`0°/90°/180°/270°`).
- **Tanques no Padrão LMC:** Tanques simples, bipartidos e tripartidos com numeração sequencial independente por compartimento (`T01`, `T02`, `T03`, `T04`...), sigla de combustível configurável e capacidade em litros.
- **Bombas e Bicos Inteligentes:** Presets para bombas simples (1 ou 2 bicos), quádrupla, sêxtupla e óctupla com rótulos `Lado A` / `Lado B`. Ao vincular um bico a um tanque/compartimento, cor e sigla do combustível são herdadas automaticamente.
- **Modo Foco e Tubulação:** Linhas curvas ou ortogonais (CAD) entre tanques e bicos, com destaque automático ao selecionar/passar o mouse sobre um tanque ou bico.
- **Auditoria Técnica Automática:** Detecta códigos hexa duplicados, numeração física duplicada, numeração LMC repetida, bicos sem vínculo e tanques ociosos com localização direta no mapa.
- **Meus Postos (Biblioteca Offline) e Modo Campo:** Armazena múltiplos postos localmente no navegador (`localStorage`), com busca, duplicação, backup completo em `.json` e modo somente leitura para conferência no pátio.
- **Relatórios e Exportação:**
  - **Tabela Resumo:** Resumo por Tanque e Resumo por Bico (`Bomba | Número | Denominação | Tanque | Código Hexa`) com cópia em CSV/Texto.
  - **PNG (Alta Resolução)** e **PDF (Relatório A4 Paisagem)** sempre em fundo branco (`#FFFFFF`) de alto contraste com legenda automática.
  - **Backup JSON** individual por posto.

## Stack Tecnológica

- **Frontend:** React 19 + TypeScript + Vite
- **Estilização:** Tailwind CSS v4 + `lucide-react`
- **Estado:** Zustand (Undo/Redo + persistência local)
- **Exportação:** SVG vetorial dedicado + `jspdf` + `jspdf-autotable`
- **Offline / PWA:** `vite-plugin-pwa` (Workbox Service Worker)

## Executando Localmente

```bash
npm install
npm run dev
```

### Verificação e Build de Produção

```bash
npm run typecheck
npm run build
```
