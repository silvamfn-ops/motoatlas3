# PROMPT MESTRE & ESPECIFICAÇÃO TÉCNICA — MOTOATLAS 3

## 1. Visão Geral & Identidade do Ecossistema
O **MotoAtlas 3** é uma Progressive Web App (PWA) de navegação em tempo real, copiloto inteligente e registo telemétrico ("caixa negra" de motociclo), desenhada para trabalhar em sinergia direta com o **MotoAtlas Replay** (visualizador 3D pós-viagem).

### Regras de Arquitetura Invioláveis
1. **Compatibilidade Estrita iOS 15.8.8 (Safari/WebKit):** Todo o código TypeScript/React, CSS e Web APIs tem de funcionar sem erros nem bloqueios no Safari do iOS 15.8.8 (iPhone dedicado montado na mota). Evitar APIs experimentais sem *fallback* seguro.
2. **Arquitetura Local-First (Sem Supabase):** Não utilizar Supabase nem bases de dados externas. Toda a aprendizagem de hábitos, tempos reais por corredor e cache de mapas vetoriais (PMTiles / Carta Militar) reside localmente no dispositivo (`localStorage` / `IndexedDB`).
3. **Nuvem Exclusiva via Google Drive:** A única ligação à nuvem serve para sincronizar os ficheiros de log da caixa negra e GPX com a pasta dedicada no **Google Drive**, garantindo integridade transacional (nenhum log local é eliminado antes da confirmação `HTTP 200` / `fileId` do Google Drive).
4. **UX Cockpit Motorsport:** Interface de alto contraste com tipografia tabular (`tabular-nums`), leitura instantânea em movimento, tempos formatados em horas e minutos (`3h 21m`) e botões de grande dimensão operáveis com luvas.

---

## 2. Roadmap Técnico MotoAtlas 3

### Fase 1 — Fundação Visual & Telemetria Básica (`v3.0.0`)
- Identidade visual *Cockpit Motorsport* (superfícies `#090d16` / `#101624`, bordas translúcidas, tipografia `tabular-nums`).
- Exibição universal de duração em **horas e minutos** (`formatarDuracaoHorasMin`) e ETA dinâmica.

### Fase 2 — Caixa Negra Forense & Sincronização Blindada (`v3.1.0`)
- Expansão do registo telemétrico para alimentar o **MotoAtlas Replay**:
  - Cinemática: Coordenadas GPS, altitude, velocidade, rumo, ângulo de inclinação (*lean angle* calibrado).
  - Ambiente: Meteorologia amostrada periodicamente (temperatura, vento, precipitação) e índice de fluidez de trânsito.
  - Eventos: Registo exato com timestamp de todos os radares, pontos negros, excessos de velocidade, recálculos e instruções de voz emitidas.
- Máquina de estados de upload para o Google Drive (`RECORDING` -> `PENDING_UPLOAD` -> `UPLOADING` -> `VERIFIED`), impedindo perda de logs em caso de falha de rede ou expiração de token OAuth.

### Fase 3 — Motor de Navegação Determinístico, Voz Estilo Waze & ETA Inteligente (`v3.2.0`)
- **Projeção Ortogonal na Polilinha:** Eliminar o "congelamento" das setas de manobra calculando o progresso contínuo sobre os segmentos da rota com raio adaptativo à velocidade.
- **Fila de Áudio Inteligente (`intercomAudioService.ts`):** Frases curtas e naturais estilo Waze, com expiração por distância (`validUntilDistance`) e *cooldown* Bluetooth para evitar cortes e sobreposições.
- **Aprendizagem Local de ETA (`habitLearningService.ts`):** Ajuste automático das estimativas de tempo para o perfil *Urban Rider* com base no histórico real guardado localmente por corredor e faixa horária.
