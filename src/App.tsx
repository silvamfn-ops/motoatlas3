import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  Navigation,
  Search,
  MapPin,
  Volume2,
  VolumeX,
  Compass,
  ShieldAlert,
  Camera,
  Fuel,
  Coffee,
  Settings,
  X,
  Play,
  Square,
  Download,
  Upload,
  Cloud,
  RefreshCw,
  Trash2,
  Crosshair,
  Sun,
  Moon,
  Map as MapIcon,
  Layers,
  Gauge,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  RotateCcw,
  Maximize2,
  Minimize2,
  Plus,
  Flag,
  Sparkles,
  HardDrive,
  Sliders,
  Eye,
  Bike,
} from 'lucide-react';

import {
  AiRouteSelector,
  ModoNavegacao,
  formatarDuracaoHorasMin,
} from './components/AiRouteSelector';
import { FreeRideView } from './components/FreeRideView';
import { ManeuverArrow, LaneGuidanceBar } from './components/ManeuverArrow';
import { MotoBrandLogo } from './components/MotoBrandLogo';

import { MARCAS_MOTA } from './data/marcasMota';
import {
  PONTOS_NEGROS_ANSR,
  PontoNegroANSR,
  calcularDistanciaMetros,
  calcularBearingGraus,
  analisarProximidadeRota,
} from './data/pontosNegrosPT';
import {
  RADARES_SINCRO_PT,
  RadarSINCRO,
  procurarRadaresOSMNaRota,
} from './data/radaresPT';

import {
  DecisaoRotaIA,
  avaliarRotasComIA,
} from './services/aiRouteService';
import {
  calcularRotasAlternativas,
  pesquisarLocal,
  LocalPonto,
  RotaCompleta,
  PerfilCondutorMota,
  PERFIS_CONDUTOR_CONFIG,
} from './services/routingService';
import {
  falarComIntercom,
  limparFilaVoz,
  listarVozesPortuguesas,
  OpcaoVozPT,
} from './services/intercomAudioService';
import { leanSensor } from './services/leanSensorService';
import {
  procurarParagensNaRota,
  ParagemRota,
} from './services/poiRouteService';
import {
  obterConfiguracaoDriveSolo,
  guardarConfiguracaoDriveSolo,
  ligarContaGoogleDriveSolo,
  desligarContaGoogleDriveSolo,
  exportarViagemAutomaticoParaDrive,
  sincronizarPendentesDrive,
  DriveSyncConfig,
} from './services/soloDriveAutoSync';
import {
  carregarPerfilHabitos,
  registarViagemNosHabitos,
  obterContextoHabitosParaDestino,
  limparPerfilHabitos,
  PerfilHabitosConducao,
} from './services/habitLearningService';
import {
  inicializarProtocoloPMTiles,
  obterRegioesOfflineGuardadas,
  registarArquivoPMTilesRegiao,
  descarregarRegiaoPMTilesPorUrl,
  removerRegiaoPMTiles,
  carregarUrlsCatalogoRegioes,
  guardarUrlsCatalogoRegioes,
  formatarTamanhoMB,
  REGIOES_IBERIA_PRESETS,
  RegiaoOfflinePMTiles,
  EstiloMapaTipo,
  PerspetivaMapaTipo,
} from './services/offlineVectorMapService';
import {
  consultarIncidentesEmRaio,
  IncidenteTransito,
} from './services/trafficService';
import {
  PontoTelemetria,
  ViagemGravada,
  resumirTelemetria,
  descarregarFicheiroGPX,
} from './services/telemetryService';
import {
  rideConditionsBuffer,
  NivelTrafegoLog,
} from './services/rideConditionsService';
import {
  iniciarSessaoBlackbox,
  gravarPontoBlackbox,
  encerrarSessaoBlackbox,
  recuperarSessoesInterrompidas,
  sincronizarCaixaNegraComDrive,
  SessaoCaixaNegra,
} from './services/blackboxStorageService';
import {
  obterInfoViaAtualOSM,
  procurarRadaresEmRaioOSM,
  grausParaPontoCardeal,
  InfoViaAtual,
} from './services/freeRideRoadService';
import {
  importarFicheiroTrilho,
  converterGPXParaRotaCompleta,
  RotaGPXSalva,
} from './services/gpxService';
import {
  autenticarGoogleDrive,
  listarFicheirosGpxNoDrive,
  descarregarConteudoGpxDrive,
  DriveGpxFileItem,
} from './services/googleDriveGpxService';
import { parseGPXParaRota } from './services/gpxService';

const STORAGE_KEYS = {
  GEMINI_KEY: 'motoatlas_gemini_api_key',
  TOMTOM_KEY: 'motoatlas_tomtom_api_key',
  GOOGLE_PLACES_KEY: 'motoatlas_google_places_key',
  MARCA_MOTA: 'motoatlas_marca_mota_id',
  PERFIL_CONDUTOR: 'motoatlas_perfil_condutor',
  AUTONOMIA_MAX: 'motoatlas_autonomia_max_km',
  AUTONOMIA_RESTANTE: 'motoatlas_autonomia_restante_km',
  VOZ_ATIVA: 'motoatlas_voz_ativa',
  VOICE_URI: 'motoatlas_voice_uri',
  ESTILO_MAPA: 'motoatlas_estilo_mapa',
  PERSPETIVA_MAPA: 'motoatlas_perspetiva_mapa',
  COR_ROTA: 'motoatlas_cor_rota_fluo',
  RADARES_PESSOAIS: 'motoatlas_radares_pessoais_v1',
  HISTORICO_VIAGENS: 'motoatlas_historico_viagens_v1',
  TRILHOS_GUARDADOS: 'motoatlas_trilhos_guardados_v1',
  SENSOR_INCLINACAO_ATIVO: 'motoatlas_lean_sensor_ativo',
};

type VistaApp = 'planeamento' | 'cockpit';
type AbaConfig = 'geral' | 'mapas' | 'drive' | 'garagem' | 'habitos';

export function App() {
  // Splash Screen
  const [mostrarSplash, setMostrarSplash] = useState<boolean>(true);

  // Marca & Visual Cockpit
  const [marcaMotaId, setMarcaMotaId] = useState<string>(
    () => localStorage.getItem(STORAGE_KEYS.MARCA_MOTA) || 'motoatlas'
  );
  const marcaAtual = useMemo(
    () => MARCAS_MOTA.find((m) => m.id === marcaMotaId) || MARCAS_MOTA[0],
    [marcaMotaId]
  );

  // Navegação e Vistas
  const [vista, setVista] = useState<VistaApp>('planeamento');
  const [cockpitEcrãGigante, setCockpitEcraGigante] = useState<boolean>(false);
  const [modalConfigAberto, setModalConfigAberto] = useState<boolean>(false);
  const [abaConfig, setAbaConfig] = useState<AbaConfig>('geral');
  const [modalCaixaNegraAberto, setModalCaixaNegraAberto] = useState<boolean>(false);

  // Chaves API & Preferências
  const [geminiApiKey, setGeminiApiKey] = useState<string>(
    () => localStorage.getItem(STORAGE_KEYS.GEMINI_KEY) || ''
  );
  const [tomtomApiKey, setTomtomApiKey] = useState<string>(
    () => localStorage.getItem(STORAGE_KEYS.TOMTOM_KEY) || ''
  );
  const [googlePlacesKey, setGooglePlacesKey] = useState<string>(
    () => localStorage.getItem(STORAGE_KEYS.GOOGLE_PLACES_KEY) || ''
  );
  const [perfilCondutor, setPerfilCondutor] = useState<PerfilCondutorMota>(
    () => (localStorage.getItem(STORAGE_KEYS.PERFIL_CONDUTOR) as PerfilCondutorMota) || 'standard'
  );
  const [autonomiaMaxKm, setAutonomiaMaxKm] = useState<number>(() =>
    Number(localStorage.getItem(STORAGE_KEYS.AUTONOMIA_MAX) || 320)
  );
  const [autonomiaRestanteKm, setAutonomiaRestanteKm] = useState<number>(() =>
    Number(localStorage.getItem(STORAGE_KEYS.AUTONOMIA_RESTANTE) || 260)
  );

  // Voz & Intercomunicador Bluetooth
  const [vozAtiva, setVozAtiva] = useState<boolean>(
    () => localStorage.getItem(STORAGE_KEYS.VOZ_ATIVA) !== 'false'
  );
  const [voiceURI, setVoiceURI] = useState<string>(
    () => localStorage.getItem(STORAGE_KEYS.VOICE_URI) || ''
  );
  const [vozesDisponiveis, setVozesDisponiveis] = useState<OpcaoVozPT[]>([]);

  // Mapa & Perspetiva
  const [estiloMapa, setEstiloMapa] = useState<EstiloMapaTipo>(
    () => (localStorage.getItem(STORAGE_KEYS.ESTILO_MAPA) as EstiloMapaTipo) || 'noite'
  );
  const [perspetivaMapa, setPerspetivaMapa] = useState<PerspetivaMapaTipo>(
    () => (localStorage.getItem(STORAGE_KEYS.PERSPETIVA_MAPA) as PerspetivaMapaTipo) || '3d_simples'
  );
  const [corRotaFluorescente, setCorRotaFluorescente] = useState<string>(
    () => localStorage.getItem(STORAGE_KEYS.COR_ROTA) || 'auto'
  );
  const [mostrarTransito, setMostrarTransito] = useState<boolean>(true);
  const [mostrarRadares, setMostrarRadares] = useState<boolean>(true);
  const [mostrarPontosNegros, setMostrarPontosNegros] = useState<boolean>(true);
  const [seguirMoto, setSeguirMoto] = useState<boolean>(true);
  const [modoHeadingUp, setModoHeadingUp] = useState<boolean>(true);

  // GPS & Sensores em Tempo Real
  const [posicaoMoto, setPosicaoMoto] = useState<{ lat: number; lng: number } | null>(null);
  const [velocidadeKmh, setVelocidadeKmh] = useState<number>(0);
  const [altitudeM, setAltitudeM] = useState<number | null>(null);
  const [headingGraus, setHeadingGraus] = useState<number>(0);
  const [gpsAccuracyM, setGpsAccuracyM] = useState<number | null>(null);
  const [gpsErroMsg, setGpsErroMsg] = useState<string | null>(null);
  const [leanSensorAtivo, setLeanSensorAtivo] = useState<boolean>(
    () => localStorage.getItem(STORAGE_KEYS.SENSOR_INCLINACAO_ATIVO) === 'true'
  );
  const [inclinacaoGraus, setInclinacaoGraus] = useState<number | null>(null);

  // Via Atual & Meteo em Condução Livre
  const [infoViaAtual, setInfoViaAtual] = useState<InfoViaAtual | null>(null);
  const [meteoAtual, setMeteoAtual] = useState<{
    tempC: number;
    windKmh: number;
    weatherText: string;
  } | null>(null);

  // Pesquisa de Origem, Paragem e Destino
  const [origem, setOrigem] = useState<LocalPonto | null>(null);
  const [paragemIntermedia, setParagemIntermedia] = useState<LocalPonto | null>(null);
  const [destino, setDestino] = useState<LocalPonto | null>(null);
  const [queryDestino, setQueryDestino] = useState<string>('');
  const [sugestoesDestino, setSugestoesDestino] = useState<LocalPonto[]>([]);
  const [pesquisandoLocal, setPesquisandoLocal] = useState<boolean>(false);
  const [pontoLongPressPendente, setPontoLongPressPendente] = useState<{
    lat: number;
    lng: number;
  } | null>(null);

  // Rotas, IA & Passos de Navegação
  const [rotas, setRotas] = useState<RotaCompleta[]>([]);
  const [rotaAtivaId, setRotaAtivaId] = useState<string>('');
  const [modoNavegacao, setModoNavegacao] = useState<ModoNavegacao>('ia');
  const [decisaoIA, setDecisaoIA] = useState<DecisaoRotaIA | null>(null);
  const [carregandoRotas, setCarregandoRotas] = useState<boolean>(false);
  const [carregandoIA, setCarregandoIA] = useState<boolean>(false);
  const [indicePassoAtual, setIndicePassoAtual] = useState<number>(0);
  const [distanciaProxManobraM, setDistanciaProxManobraM] = useState<number>(0);
  const [manobraFocada, setManobraFocada] = useState<{
    lat: number;
    lng: number;
    instrucao: string;
    trigger: number;
  } | null>(null);

  // Radares (SINCRO + OSM + Pessoais) & Incidentes
  const [radaresOSM, setRadaresOSM] = useState<RadarSINCRO[]>([]);
  const [radaresPessoais, setRadaresPessoais] = useState<RadarSINCRO[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEYS.RADARES_PESSOAIS) || '[]');
    } catch {
      return [];
    }
  });
  const [incidentesLivres, setIncidentesLivres] = useState<IncidenteTransito[]>([]);
  const [alertaBannerAtivo, setAlertaBannerAtivo] = useState<{
    tipo: 'radar' | 'ponto_negro' | 'incidente' | 'fora_rota';
    titulo: string;
    subtitulo: string;
  } | null>(null);

  // POIs na Rota (Combustível / Café)
  const [poisEncontrados, setPoisEncontrados] = useState<ParagemRota[]>([]);
  const [carregandoPois, setCarregandoPois] = useState<boolean>(false);
  const [tipoPoiAberto, setTipoPoiAberto] = useState<'combustivel' | 'cafe' | null>(null);

  // Caixa Negra & Telemetria
  const [gravandoCaixaNegra, setGravandoCaixaNegra] = useState<boolean>(false);
  const [sessaoCaixaNegraAtiva, setSessaoCaixaNegraAtiva] = useState<SessaoCaixaNegra | null>(null);
  const [pontosGravadosCount, setPontosGravadosCount] = useState<number>(0);
  const [historicoViagens, setHistoricoViagens] = useState<ViagemGravada[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEYS.HISTORICO_VIAGENS) || '[]');
    } catch {
      return [];
    }
  });

  // Trilhos GPX/KML/KMZ Guardados
  const [trilhosGuardados, setTrilhosGuardados] = useState<RotaGPXSalva[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEYS.TRILHOS_GUARDADOS) || '[]');
    } catch {
      return [];
    }
  });

  // Mapas Offline PMTiles Multi-Região
  const [regioesOffline, setRegioesOffline] = useState<RegiaoOfflinePMTiles[]>(() =>
    obterRegioesOfflineGuardadas()
  );
  const [offlineMapVersion, setOfflineMapVersion] = useState<number>(0);
  const [urlsCatalogo, setUrlsCatalogo] = useState<Record<string, string>>(() =>
    carregarUrlsCatalogoRegioes()
  );
  const [estadoDownloadMapa, setEstadoDownloadMapa] = useState<{
    regiaoId: string | null;
    percentagem: number | null;
    texto: string;
  }>({ regiaoId: null, percentagem: null, texto: '' });

  // Google Drive Sync & Hábitos
  const [driveConfig, setDriveConfig] = useState<DriveSyncConfig>(() =>
    obterConfiguracaoDriveSolo()
  );
  const [driveClientIdInput, setDriveClientIdInput] = useState<string>(
    () => obterConfiguracaoDriveSolo().clientId
  );
  const [driveFolderInput, setDriveFolderInput] = useState<string>(
    () => obterConfiguracaoDriveSolo().folderName
  );
  const [driveAutoSyncInput, setDriveAutoSyncInput] = useState<boolean>(
    () => obterConfiguracaoDriveSolo().autoSyncEnabled
  );
  const [driveStatusMsg, setDriveStatusMsg] = useState<string>('');
  const [ficheirosGpxDrive, setFicheirosGpxDrive] = useState<DriveGpxFileItem[]>([]);
  const [carregandoDriveFiles, setCarregandoDriveFiles] = useState<boolean>(false);
  const [perfilHabitos, setPerfilHabitos] = useState<PerfilHabitosConducao>(() =>
    carregarPerfilHabitos()
  );

  // Refs operacionais para evitar re-renders desnecessários no loop GPS
  const pontosSessaoRef = useRef<PontoTelemetria[]>([]);
  const sessaoBlackboxRef = useRef<SessaoCaixaNegra | null>(null);
  const ultimoPontoGravadoTsRef = useRef<number>(0);
  const alertasFaladosRef = useRef>(new Map());
  const ultimoRecalculoTsRef = useRef<number>(0);
  const ultimoCheckViaTsRef = useRef<number>(0);
  const ultimoCheckMeteoTsRef = useRef<number>(0);
  const ultimoCheckIncidentesTsRef = useRef<number>(0);
  const ultimaPosicaoParaDistanciaRef = useRef<{ lat: number; lng: number } | null>(null);
  const ultimoPassoFaladoRef = useRef<string>('');

  // Rota ativa calculada
  const rotaAtiva = useMemo(
    () => rotas.find((r) => r.id === rotaAtivaId) || rotas[0] || null,
    [rotas, rotaAtivaId]
  );

  // Lista combinada de radares (SINCRO + OSM + Pessoais)
  const todosRadares = useMemo(() => {
    const map = new Map<string, RadarSINCRO>();
    RADARES_SINCRO_PT.forEach((r) => map.set(r.id, r));
    radaresOSM.forEach((r) => map.set(r.id, r));
    radaresPessoais.forEach((r) => map.set(r.id, r));
    return Array.from(map.values());
  }, [radaresOSM, radaresPessoais]);

  // Todos os incidentes ativos
  const todosIncidentes = useMemo(() => {
    if (rotaAtiva && rotaAtiva.incidentesTransitoRota.length > 0) {
      return rotaAtiva.incidentesTransitoRota;
    }
    return incidentesLivres;
  }, [rotaAtiva, incidentesLivres]);

  // Esconder Splash Screen após 1.4s
  useEffect(() => {
    const timer = window.setTimeout(() => setMostrarSplash(false), 1400);
    return () => window.clearTimeout(timer);
  }, []);

  // Inicializar PMTiles offline e recuperar sessões interrompidas da Caixa Negra
  useEffect(() => {
    inicializarProtocoloPMTiles(maplibregl)
      .then((lista) => {
        setRegioesOffline(lista);
        if (lista.length > 0) {
          setOfflineMapVersion((v) => v + 1);
        }
      })
      .catch(() => {});

    recuperarSessoesInterrompidas().catch(() => {});
  }, []);

  // Carregar vozes PT-PT disponíveis
  useEffect(() => {
    const atualizarVozes = () => {
      const lista = listarVozesPortuguesas();
      setVozesDisponiveis(lista);
      if (!voiceURI && lista.length > 0) {
        const ptPt = lista.find((v) => v.lang.toLowerCase().includes('pt-pt')) || lista[0];
        setVoiceURI(ptPt.voiceURI);
      }
    };
    atualizarVozes();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = atualizarVozes;
    }
  }, [voiceURI]);

  // Persistir definições
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.GEMINI_KEY, geminiApiKey);
  }, [geminiApiKey]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.TOMTOM_KEY, tomtomApiKey);
  }, [tomtomApiKey]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.GOOGLE_PLACES_KEY, googlePlacesKey);
  }, [googlePlacesKey]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.MARCA_MOTA, marcaMotaId);
  }, [marcaMotaId]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.PERFIL_CONDUTOR, perfilCondutor);
  }, [perfilCondutor]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.AUTONOMIA_MAX, String(autonomiaMaxKm));
  }, [autonomiaMaxKm]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.AUTONOMIA_RESTANTE, String(autonomiaRestanteKm));
  }, [autonomiaRestanteKm]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.VOZ_ATIVA, String(vozAtiva));
  }, [vozAtiva]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.VOICE_URI, voiceURI);
  }, [voiceURI]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.ESTILO_MAPA, estiloMapa);
  }, [estiloMapa]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.PERSPETIVA_MAPA, perspetivaMapa);
  }, [perspetivaMapa]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.COR_ROTA, corRotaFluorescente);
  }, [corRotaFluorescente]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.RADARES_PESSOAIS, JSON.stringify(radaresPessoais));
  }, [radaresPessoais]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.HISTORICO_VIAGENS, JSON.stringify(historicoViagens.slice(0, 30)));
  }, [historicoViagens]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.TRILHOS_GUARDADOS, JSON.stringify(trilhosGuardados.slice(0, 20)));
  }, [trilhosGuardados]);

  // Sensor de Inclinação (Lean Angle)
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.SENSOR_INCLINACAO_ATIVO, String(leanSensorAtivo));
    if (!leanSensorAtivo) {
      leanSensor.parar();
      setInclinacaoGraus(null);
      return;
    }

    let intervalId: number | null = null;
    leanSensor.solicitarPermissaoEIniciar().then((ok) => {
      if (ok) {
        intervalId = window.setInterval(() => {
          setInclinacaoGraus(leanSensor.getInclinacaoAtual());
        }, 120);
      } else {
        setLeanSensorAtivo(false);
      }
    });

    return () => {
      if (intervalId !== null) window.clearInterval(intervalId);
      leanSensor.parar();
    };
  }, [leanSensorAtivo]);

  // Wake Lock para manter o ecrã ligado no suporte da mota (com fallback seguro iOS 15.8.8)
  useEffect(() => {
    let wakeLock: any = null;
    const ativarWakeLock = async () => {
      try {
        if ('wakeLock' in navigator && document.visibilityState === 'visible') {
          wakeLock = await (navigator as any).wakeLock.request('screen');
        }
      } catch {
        // Ignora se iOS 15.8.8 não suportar WakeLock API
      }
    };
    ativarWakeLock();
    const onVis = () => {
      if (document.visibilityState === 'visible') ativarWakeLock();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      if (wakeLock) {
        wakeLock.release().catch(() => {});
      }
    };
  }, []);

  // Recalcular rotas a partir de uma origem e destino
  const executarCalculoRotas = useCallback(
    async (
      pontoOrigem: LocalPonto,
      pontoDestino: LocalPonto,
      pontoParagem?: LocalPonto | null,
      silencioso = false
    ) => {
      if (!silencioso) {
        setCarregandoRotas(true);
        setDecisaoIA(null);
      }
      try {
        const calculadas = await calcularRotasAlternativas(
          pontoOrigem,
          pontoDestino,
          pontoParagem,
          todosRadares,
          tomtomApiKey,
          perfilCondutor
        );

        if (calculadas.length === 0) {
          return;
        }

        // Aplicar aprendizagem de hábitos (ETA histórico local)
        const contextoHabitos = obterContextoHabitosParaDestino(pontoDestino.nome);
        if (
          contextoHabitos.tempoMedioHistoricoMin &&
          perfilCondutor === 'urban' &&
          calculadas[0]
        ) {
          const mediaHist = contextoHabitos.tempoMedioHistoricoMin;
          const estimativaAtual = calculadas[0].tempoEstimadoMin;
          if (Math.abs(mediaHist - estimativaAtual) <= 25) {
            calculadas[0].tempoEstimadoMin = Math.round(
              estimativaAtual * 0.65 + mediaHist * 0.35
            );
          }
        }

        setRotas(calculadas);
        setIndicePassoAtual(0);
        ultimoPassoFaladoRef.current = '';

        // Pesquisar radares OSM dinâmicos ao longo da rota principal
        procurarRadaresOSMNaRota(calculadas[0].coordenadas)
          .then((novosOsm) => {
            if (novosOsm.length > 0) {
              setRadaresOSM((prev) => {
                const map = new Map<string, RadarSINCRO>();
                prev.forEach((r) => map.set(r.id, r));
                novosOsm.forEach((r) => map.set(r.id, r));
                return Array.from(map.values());
              });
            }
          })
          .catch(() => {});

        // Selecionar rota conforme modo ativo
        if (modoNavegacao === 'rapida') {
          const r = calculadas.find((x) => x.tipoVia === 'rapida') || calculadas[0];
          setRotaAtivaId(r.id);
        } else if (modoNavegacao === 'sem_portagens') {
          const r = calculadas.find((x) => x.tipoVia === 'sem_portagens') || calculadas[0];
          setRotaAtivaId(r.id);
        } else if (modoNavegacao === 'sinuosa') {
          const r = calculadas.find((x) => x.tipoVia === 'sinuosa') || calculadas[0];
          setRotaAtivaId(r.id);
        } else {
          // Modo IA Waze
          setCarregandoIA(true);
          try {
            const decisao = await avaliarRotasComIA(geminiApiKey, calculadas, {
              veiculo: 'mota',
              perfilCondutor,
              contextoHabitosPrompt: contextoHabitos.resumoPrompt,
              viasPreferidasHabito: contextoHabitos.viasPreferidas,
            });
            setDecisaoIA(decisao);
            const escolhida =
              calculadas.find((x) => x.id === decisao.rota_escolhida_id) || calculadas[0];
            setRotaAtivaId(escolhida.id);
          } finally {
            setCarregandoIA(false);
          }
        }
      } finally {
        setCarregandoRotas(false);
      }
    },
    [todosRadares, tomtomApiKey, perfilCondutor, modoNavegacao, geminiApiKey]
  );

  // Mudança de modo de rota (IA / Rápida / S/ Portagens / Touring)
  const handleChangeModoNavegacao = async (novoModo: ModoNavegacao) => {
    setModoNavegacao(novoModo);
    if (rotas.length === 0) return;

    if (novoModo === 'rapida') {
      const r = rotas.find((x) => x.tipoVia === 'rapida') || rotas[0];
      setRotaAtivaId(r.id);
    } else if (novoModo === 'sem_portagens') {
      const r = rotas.find((x) => x.tipoVia === 'sem_portagens') || rotas[0];
      setRotaAtivaId(r.id);
    } else if (novoModo === 'sinuosa') {
      const r = rotas.find((x) => x.tipoVia === 'sinuosa') || rotas[0];
      setRotaAtivaId(r.id);
    } else if (novoModo === 'ia') {
      if (decisaoIA) {
        const r = rotas.find((x) => x.id === decisaoIA.rota_escolhida_id) || rotas[0];
        setRotaAtivaId(r.id);
      } else if (destino) {
        setCarregandoIA(true);
        try {
          const ctx = obterContextoHabitosParaDestino(destino.nome);
          const decisao = await avaliarRotasComIA(geminiApiKey, rotas, {
            veiculo: 'mota',
            perfilCondutor,
            contextoHabitosPrompt: ctx.resumoPrompt,
            viasPreferidasHabito: ctx.viasPreferidas,
          });
          setDecisaoIA(decisao);
          const r = rotas.find((x) => x.id === decisao.rota_escolhida_id) || rotas[0];
          setRotaAtivaId(r.id);
        } finally {
          setCarregandoIA(false);
        }
      }
    }
  };

  // Mudança de perfil de condutor (Urban Rider / Standard / Touring)
  const handleChangePerfilCondutor = async (novoPerfil: PerfilCondutorMota) => {
    setPerfilCondutor(novoPerfil);
    const origemEfetiva =
      origem ||
      (posicaoMoto
        ? { nome: 'Posição Atual GPS', lat: posicaoMoto.lat, lng: posicaoMoto.lng }
        : null);
    if (origemEfetiva && destino) {
      await executarCalculoRotas(origemEfetiva, destino, paragemIntermedia);
    }
  };

  // Pesquisa de destinos com debounce
  useEffect(() => {
    const q = queryDestino.trim();
    if (q.length < 2) {
      setSugestoesDestino([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      setPesquisandoLocal(true);
      try {
        const res = await pesquisarLocal(q, {
          googleApiKey: googlePlacesKey,
          posicaoAtual: posicaoMoto,
        });
        setSugestoesDestino(res);
      } finally {
        setPesquisandoLocal(false);
      }
    }, 350);

    return () => window.clearTimeout(timer);
  }, [queryDestino, googlePlacesKey, posicaoMoto]);

  // Selecionar destino da lista ou toque longo no mapa
  const selecionarDestinoETracar = async (novoDestino: LocalPonto) => {
    setDestino(novoDestino);
    setQueryDestino(novoDestino.nome);
    setSugestoesDestino([]);
    setPontoLongPressPendente(null);

    const pontoPartida: LocalPonto =
      origem ||
      (posicaoMoto
        ? { nome: 'Localização Atual GPS', lat: posicaoMoto.lat, lng: posicaoMoto.lng }
        : { nome: 'Lisboa (Centro)', lat: 38.7223, lng: -9.1393 });

    if (!origem) {
      setOrigem(pontoPartida);
    }

    await executarCalculoRotas(pontoPartida, novoDestino, paragemIntermedia);
  };

  // Iniciar / Parar gravação da Caixa Negra Forense v3.1.0
  const iniciarGravacaoCaixaNegra = async (nomeBase?: string) => {
    if (gravandoCaixaNegra) return;
    const titulo =
      nomeBase || (destino ? `Rota: ${destino.nome}` : 'Condução Livre MotoAtlas');
    try {
      const sessao = await iniciarSessaoBlackbox(titulo);
      sessaoBlackboxRef.current = sessao;
      setSessaoCaixaNegraAtiva(sessao);
      pontosSessaoRef.current = [];
      setPontosGravadosCount(0);
      setGravandoCaixaNegra(true);
    } catch {
      // Fallback em memória caso IndexedDB esteja restrito
      const fallbackSessao: SessaoCaixaNegra = {
        sessionId: `trip_${Date.now()}`,
        nomeBase: titulo,
        inicioMs: Date.now(),
        syncStatus: 'RECORDING',
      };
      sessaoBlackboxRef.current = fallbackSessao;
      setSessaoCaixaNegraAtiva(fallbackSessao);
      pontosSessaoRef.current = [];
      setPontosGravadosCount(0);
      setGravandoCaixaNegra(true);
    }
  };

  const terminarGravacaoCaixaNegra = async () => {
    if (!gravandoCaixaNegra) return;
    setGravandoCaixaNegra(false);

    const sessao = sessaoBlackboxRef.current;
    const pontos = [...pontosSessaoRef.current];
    sessaoBlackboxRef.current = null;
    setSessaoCaixaNegraAtiva(null);

    if (sessao) {
      await encerrarSessaoBlackbox(sessao.sessionId).catch(() => {});
    }

    if (pontos.length >= 2 && sessao) {
      const viagemResumo = resumirTelemetria(
        sessao.nomeBase,
        pontos,
        sessao.inicioMs,
        sessao.sessionId
      );
      if (viagemResumo) {
        setHistoricoViagens((prev) => [viagemResumo, ...prev.slice(0, 29)]);
        const novoPerfilHabitos = registarViagemNosHabitos(
          viagemResumo,
          rotaAtiva?.resumo
        );
        setPerfilHabitos(novoPerfilHabitos);

        // Sincronização automática com Google Drive
        const cfg = obterConfiguracaoDriveSolo();
        if (cfg.autoSyncEnabled && cfg.clientId) {
          exportarViagemAutomaticoParaDrive(viagemResumo)
            .then(() => setDriveConfig(obterConfiguracaoDriveSolo()))
            .catch(() => {});
        }
      }
    }
  };

  // WatchPosition GPS Contínuo + Motor Determinístico de Navegação + Caixa Negra
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setGpsErroMsg('Geolocalização não suportada neste dispositivo.');
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setGpsErroMsg(null);
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const speedMs = typeof pos.coords.speed === 'number' && pos.coords.speed >= 0 ? pos.coords.speed : 0;
        const velKmh = Math.round(speedMs * 3.6);
        const alt = typeof pos.coords.altitude === 'number' ? pos.coords.altitude : null;
        const acc = typeof pos.coords.accuracy === 'number' ? Math.round(pos.coords.accuracy) : null;

        let heading = pos.coords.heading;
        if (
          (typeof heading !== 'number' || !Number.isFinite(heading) || velKmh < 4) &&
          ultimaPosicaoParaDistanciaRef.current
        ) {
          const distMov = calcularDistanciaMetros(
            ultimaPosicaoParaDistanciaRef.current.lat,
            ultimaPosicaoParaDistanciaRef.current.lng,
            lat,
            lng
          );
          if (distMov >= 4) {
            heading = calcularBearingGraus(
              ultimaPosicaoParaDistanciaRef.current.lat,
              ultimaPosicaoParaDistanciaRef.current.lng,
              lat,
              lng
            );
          }
        }

        // Descontar distância percorrida na autonomia restante
        if (ultimaPosicaoParaDistanciaRef.current) {
          const dMetros = calcularDistanciaMetros(
            ultimaPosicaoParaDistanciaRef.current.lat,
            ultimaPosicaoParaDistanciaRef.current.lng,
            lat,
            lng
          );
          if (dMetros > 5 && dMetros < 2000) {
            setAutonomiaRestanteKm((prev) =>
              Math.max(0, Number((prev - dMetros / 1000).toFixed(2)))
            );
          }
        }
        ultimaPosicaoParaDistanciaRef.current = { lat, lng };

        setPosicaoMoto({ lat, lng });
        setVelocidadeKmh(velKmh);
        setAltitudeM(alt);
        setGpsAccuracyM(acc);
        if (typeof heading === 'number' && Number.isFinite(heading)) {
          setHeadingGraus(heading);
        }

        const agora = Date.now();

        // 1. Gravação contínua da Caixa Negra (a cada 1.2s)
        if (sessaoBlackboxRef.current && agora - ultimoPontoGravadoTsRef.current >= 1200) {
          ultimoPontoGravadoTsRef.current = agora;
          const snapCond = rideConditionsBuffer.consumirSnapshotParaLog();
          const ponto: PontoTelemetria = {
            lat,
            lng,
            alt,
            speedKmh: velKmh,
            headingDeg: typeof heading === 'number' && Number.isFinite(heading) ? Math.round(heading) : null,
            accuracyM: acc,
            leanDeg: leanSensor.getInclinacaoAtual(),
            tempC: snapCond.tempC,
            windKmh: snapCond.windKmh,
            humidityPct: snapCond.humidityPct,
            weatherCode: snapCond.weatherCode,
            weatherText: snapCond.weatherText,
            trafficLevel: snapCond.trafficLevel,
            trafficSource: snapCond.trafficSource,
            alerts: snapCond.alerts.length > 0 ? snapCond.alerts : undefined,
            timestampISO: new Date().toISOString(),
          };
          pontosSessaoRef.current.push(ponto);
          setPontosGravadosCount(pontosSessaoRef.current.length);
          gravarPontoBlackbox(sessaoBlackboxRef.current.sessionId, ponto).catch(() => {});
        }

        // 2. Verificar Radares Próximos (SINCRO + OSM + Pessoais)
        for (const rad of todosRadares) {
          const dist = calcularDistanciaMetros(lat, lng, rad.lat, rad.lng);
          if (dist <= rad.raioAlertaMetros) {
            const ultimoAlerta = alertasFaladosRef.current.get(rad.id) || 0;
            if (agora - ultimoAlerta > 45_000) {
              alertasFaladosRef.current.set(rad.id, agora);
              const acimaLimite = velKmh > rad.limiteKmh + 4;
              const titulo = `Radar ${rad.via} • Limite ${rad.limiteKmh} km/h`;
              const subtitulo = `${rad.local} (${dist} m)`;
              setAlertaBannerAtivo({ tipo: 'radar', titulo, subtitulo });
              rideConditionsBuffer.registarAlerta({
                tipo: 'RADAR',
                severidade: acimaLimite ? 'CRITICAL' : 'WARN',
                descricao: `${titulo} - ${subtitulo}`,
                valor: rad.limiteKmh,
              });
              falarComIntercom(
                acimaLimite
                  ? `Atenção, radar a ${dist} metros. Reduza para ${rad.limiteKmh}.`
                  : `Radar a ${dist} metros, limite ${rad.limiteKmh}.`,
                vozAtiva,
                voiceURI,
                acimaLimite
              );
            }
          }
        }

        // 3. Verificar Pontos Negros ANSR
        for (const pn of PONTOS_NEGROS_ANSR) {
          const dist = calcularDistanciaMetros(lat, lng, pn.lat, pn.lng);
          if (dist <= pn.raioAlertaMetros) {
            const ultimoAlerta = alertasFaladosRef.current.get(pn.id) || 0;
            if (agora - ultimoAlerta > 60_000) {
              alertasFaladosRef.current.set(pn.id, agora);
              setAlertaBannerAtivo({
                tipo: 'ponto_negro',
                titulo: `Ponto Negro ANSR (${pn.via})`,
                subtitulo: `${pn.zona} • ${pn.riscoMotociclistas}`,
              });
              rideConditionsBuffer.registarAlerta({
                tipo: 'PONTO_NEGRO',
                severidade: 'WARN',
                descricao: `Ponto Negro ${pn.via}: ${pn.zona}`,
              });
              falarComIntercom(
                `Atenção, zona de sinistralidade na ${pn.via}. ${pn.riscoMotociclistas}.`,
                vozAtiva,
                voiceURI
              );
            }
          }
        }

        // 4. Atualização periódica de via local, meteorologia e trânsito (Condução Livre)
        if (agora - ultimoCheckViaTsRef.current > 22_000) {
          ultimoCheckViaTsRef.current = agora;
          obterInfoViaAtualOSM(lat, lng)
            .then((info) => {
              if (info) setInfoViaAtual(info);
            })
            .catch(() => {});

          procurarRadaresEmRaioOSM(lat, lng, 12000)
            .then((rads) => {
              if (rads.length > 0) {
                setRadaresOSM((prev) => {
                  const m = new Map<string, RadarSINCRO>();
                  prev.forEach((x) => m.set(x.id, x));
                  rads.forEach((x) => m.set(x.id, x));
                  return Array.from(m.values());
                });
              }
            })
            .catch(() => {});
        }

        if (agora - ultimoCheckMeteoTsRef.current > 180_000) {
          ultimoCheckMeteoTsRef.current = agora;
          fetch(
            `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}¤t=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m`
          )
            .then((r) => r.json())
            .then((d) => {
              if (d?.current) {
                const tempC = Number(d.current.temperature_2m);
                const windKmh = Number(d.current.wind_speed_10m);
                const humidityPct = Number(d.current.relative_humidity_2m);
                const code = Number(d.current.weather_code);
                const weatherText =
                  code >= 61 ? 'Chuva' : code >= 51 ? 'Chuvisco' : code >= 45 ? 'Nevoeiro' : code <= 3 ? 'Limpo' : 'Nublado';
                setMeteoAtual({ tempC, windKmh, weatherText });
                rideConditionsBuffer.atualizarMeteo({
                  tempC,
                  windKmh,
                  humidityPct,
                  weatherCode: code,
                  weatherText,
                });
              }
            })
            .catch(() => {});
        }

        if (tomtomApiKey.trim() && agora - ultimoCheckIncidentesTsRef.current > 90_000) {
          ultimoCheckIncidentesTsRef.current = agora;
          consultarIncidentesEmRaio(tomtomApiKey, lat, lng, 12)
            .then((incs) => {
              setIncidentesLivres(incs);
              const nivel: NivelTrafegoLog =
                incs.some((i) => i.tipo === 'corte_estrada')
                  ? 'parado'
                  : incs.some((i) => i.tipo === 'acidente')
                  ? 'lento'
                  : incs.length > 0
                  ? 'moderado'
                  : 'livre';
              rideConditionsBuffer.atualizarTrafego(nivel, 'tomtom');
            })
            .catch(() => {});
        }
      },
      (err) => {
        setGpsErroMsg(`Sinal GPS: ${err.message}`);
      },
      {
        enableHighAccuracy: true,
        maximumAge: 1000,
        timeout: 10000,
      }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [todosRadares, vozAtiva, voiceURI, tomtomApiKey]);

  // Motor Determinístico de Turn-by-Turn (avanço contínuo dos passos + recálculo fora de rota)
  useEffect(() => {
    if (vista !== 'cockpit' || !rotaAtiva || !posicaoMoto) return;

    const { distanciaMetros: distAoEixo } = analisarProximidadeRota(
      posicaoMoto.lat,
      posicaoMoto.lng,
      rotaAtiva.coordenadas
    );

    // Detetar saída da rota (> 85m do eixo) e recalcular automaticamente
    if (distAoEixo > 85 && destino) {
      const agora = Date.now();
      if (agora - ultimoRecalculoTsRef.current > 14_000) {
        ultimoRecalculoTsRef.current = agora;
        setAlertaBannerAtivo({
          tipo: 'fora_rota',
          titulo: 'A recalcular trajeto...',
          subtitulo: `Desvio detetado (${distAoEixo} m fora da rota)`,
        });
        falarComIntercom('A recalcular rota.', vozAtiva, voiceURI, true);
        const novaOrigem: LocalPonto = {
          nome: 'Recálculo GPS',
          lat: posicaoMoto.lat,
          lng: posicaoMoto.lng,
        };
        setOrigem(novaOrigem);
        executarCalculoRotas(novaOrigem, destino, paragemIntermedia, true);
      }
      return;
    }

    const passos = rotaAtiva.passos || [];
    if (passos.length === 0) return;

    // Encontrar o passo futuro mais próximo ao longo da sequência (evita congelar em passos passados)
    let idxAlvo = Math.min(indicePassoAtual, passos.length - 1);
    const raioConclusao = Math.max(28, Math.min(65, Math.round(velocidadeKmh * 0.65)));

    for (let i = idxAlvo; i < passos.length - 1; i++) {
      const pCoord = passos[i].coordenada;
      const dPasso = calcularDistanciaMetros(
        posicaoMoto.lat,
        posicaoMoto.lng,
        pCoord[0],
        pCoord[1]
      );
      if (dPasso <= raioConclusao) {
        idxAlvo = i + 1;
      } else {
        break;
      }
    }

    if (idxAlvo !== indicePassoAtual) {
      setIndicePassoAtual(idxAlvo);
    }

    const passoAtual = passos[idxAlvo];
    if (!passoAtual) return;

    const distManobra = calcularDistanciaMetros(
      posicaoMoto.lat,
      posicaoMoto.lng,
      passoAtual.coordenada[0],
      passoAtual.coordenada[1]
    );
    setDistanciaProxManobraM(distManobra);

    // Anúncio de voz estilo Waze (a ~400m e ~90m antes da manobra)
    const etapaVoz =
      distManobra <= 105 ? 'curto' : distManobra <= 420 && distManobra >= 260 ? 'medio' : null;
    if (etapaVoz) {
      const chavePasso = `${idxAlvo}_${etapaVoz}`;
      if (ultimoPassoFaladoRef.current !== chavePasso) {
        ultimoPassoFaladoRef.current = chavePasso;
        const ruaTxt =
          passoAtual.rua && passoAtual.rua !== 'Via sem nome' ? ` para ${passoAtual.rua}` : '';
        const frase =
          etapaVoz === 'curto'
            ? `${passoAtual.instrucao}${ruaTxt}.`
            : `Em ${Math.round(distManobra / 10) * 10} metros, ${passoAtual.instrucao.toLowerCase()}${ruaTxt}.`;
        falarComIntercom(frase, vozAtiva, voiceURI);
      }
    }
  }, [
    vista,
    rotaAtiva,
    posicaoMoto,
    indicePassoAtual,
    velocidadeKmh,
    destino,
    paragemIntermedia,
    vozAtiva,
    voiceURI,
    executarCalculoRotas,
  ]);

  // Limpar banner de alerta após 7 segundos
  useEffect(() => {
    if (!alertaBannerAtivo) return;
    const t = window.setTimeout(() => setAlertaBannerAtivo(null), 7000);
    return () => window.clearTimeout(t);
  }, [alertaBannerAtivo]);

  // Iniciar Cockpit de Navegação (com rota ou em Condução Livre)
  const handleIniciarCockpit = async (comGravacao = true) => {
    setVista('cockpit');
    setSeguirMoto(true);
    setModoHeadingUp(true);
    if (comGravacao && !gravandoCaixaNegra) {
      await iniciarGravacaoCaixaNegra(
        destino ? `Rota: ${destino.nome}` : 'Condução Livre MotoAtlas'
      );
    }
    if (rotaAtiva) {
      falarComIntercom(
        `Navegação iniciada para ${destino?.nome || 'destino'}. ${formatarDuracaoHorasMin(
          rotaAtiva.tempoEstimadoMin
        )}.`,
        vozAtiva,
        voiceURI
      );
    } else {
      falarComIntercom('Modo condução livre ativo. Boa viagem.', vozAtiva, voiceURI);
    }
  };

  // Terminar Cockpit e regressar ao planeamento
  const handleTerminarCockpit = async () => {
    limparFilaVoz();
    if (gravandoCaixaNegra) {
      await terminarGravacaoCaixaNegra();
    }
    setCockpitEcraGigante(false);
    setVista('planeamento');
  };

  // Marcar Radar Pessoal na posição atual da mota
  const handleMarcarRadarNaPosicaoAtual = () => {
    if (!posicaoMoto) return;
    const novo: RadarSINCRO = {
      id: `pessoal_${Date.now()}`,
      via: infoViaAtual?.nomeVia || 'Ponto Pessoal',
      local: `Marcado em viagem (${new Date().toLocaleTimeString('pt-PT', {
        hour: '2-digit',
        minute: '2-digit',
      })})`,
      tipo: 'pessoal',
      limiteKmh: infoViaAtual?.limiteKmh || 80,
      lat: posicaoMoto.lat,
      lng: posicaoMoto.lng,
      raioAlertaMetros: 550,
    };
    setRadaresPessoais((prev) => [novo, ...prev]);
    falarComIntercom('Radar pessoal guardado nesta posição.', vozAtiva, voiceURI, true);
  };

  // Remover Radar Pessoal
  const handleRemoverRadarPessoal = (id: string) => {
    setRadaresPessoais((prev) => prev.filter((r) => r.id !== id));
  };

  // Procurar POIs (Gasolina ou Café) ao longo da rota ativa
  const handleProcurarPoisRota = async (categoria: 'combustivel' | 'cafe') => {
    if (!rotaAtiva) return;
    if (tipoPoiAberto === categoria) {
      setTipoPoiAberto(null);
      return;
    }
    setTipoPoiAberto(categoria);
    setCarregandoPois(true);
    try {
      const lista = await procurarParagensNaRota(rotaAtiva.coordenadas, categoria);
      setPoisEncontrados(lista);
    } finally {
      setCarregandoPois(false);
    }
  };

  // Adicionar POI como paragem intermédia
  const handleAdicionarParagemPoi = async (poi: ParagemRota) => {
    setParagemIntermedia(poi);
    setTipoPoiAberto(null);
    const pontoPartida: LocalPonto =
      posicaoMoto
        ? { nome: 'Posição Atual GPS', lat: posicaoMoto.lat, lng: posicaoMoto.lng }
        : origem || { nome: 'Partida', lat: poi.lat, lng: poi.lng };
    if (destino) {
      await executarCalculoRotas(pontoPartida, destino, poi);
      falarComIntercom(`Paragem adicionada em ${poi.nome}.`, vozAtiva, voiceURI, true);
    }
  };

  // Importar ficheiro GPX / KML / KMZ
  const handleImportarFicheiroTrilho = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const trilho = await importarFicheiroTrilho(file);
    if (!trilho) return;
    setTrilhosGuardados((prev) => [trilho, ...prev.filter((t) => t.id !== trilho.id)]);
    aplicarTrilhoGuardado(trilho);
  };

  const aplicarTrilhoGuardado = (trilho: RotaGPXSalva) => {
    const rotaConvertida = converterGPXParaRotaCompleta(trilho, todosRadares);
    const ultimoPt = trilho.coordenadas[trilho.coordenadas.length - 1];
    const primeiroPt = trilho.coordenadas[0];
    setOrigem({ nome: `Início: ${trilho.nome}`, lat: primeiroPt[0], lng: primeiroPt[1] });
    setDestino({ nome: trilho.nome, lat: ultimoPt[0], lng: ultimoPt[1] });
    setQueryDestino(trilho.nome);
    setRotas([rotaConvertida]);
    setRotaAtivaId(rotaConvertida.id);
    setIndicePassoAtual(0);
  };

  // Upload local de ficheiro .pmtiles
  const handleImportarPMTilesLocal = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setEstadoDownloadMapa({
      regiaoId: 'local',
      percentagem: 50,
      texto: `A importar ${file.name}...`,
    });
    try {
      const lista = await registarArquivoPMTilesRegiao(file, maplibregl, {
        onProgresso: (msg) =>
          setEstadoDownloadMapa({ regiaoId: 'local', percentagem: 80, texto: msg }),
      });
      setRegioesOffline(lista);
      setOfflineMapVersion((v) => v + 1);
      setEstadoDownloadMapa({ regiaoId: null, percentagem: null, texto: '' });
    } catch (err: any) {
      setEstadoDownloadMapa({
        regiaoId: null,
        percentagem: null,
        texto: `Erro: ${err?.message || 'Ficheiro inválido'}`,
      });
    }
  };

  // Download direto de região .pmtiles por URL
  const handleDescarregarRegiaoUrl = async (presetId: string, nomeRegiao: string) => {
    const url = (urlsCatalogo[presetId] || '').trim();
    if (!url) return;
    setEstadoDownloadMapa({
      regiaoId: presetId,
      percentagem: 0,
      texto: 'A iniciar transferência...',
    });
    try {
      const lista = await descarregarRegiaoPMTilesPorUrl(url, maplibregl, {
        regiaoId: presetId,
        nomeRegiao,
        onProgresso: (pct, txt) =>
          setEstadoDownloadMapa({ regiaoId: presetId, percentagem: pct, texto: txt }),
      });
      setRegioesOffline(lista);
      setOfflineMapVersion((v) => v + 1);
      setEstadoDownloadMapa({ regiaoId: null, percentagem: null, texto: '' });
    } catch (err: any) {
      setEstadoDownloadMapa({
        regiaoId: null,
        percentagem: null,
        texto: `Erro: ${err?.message || 'Falha no download'}`,
      });
    }
  };

  // Ações Google Drive
  const handleLigarGoogleDrive = async () => {
    setDriveStatusMsg('A autenticar com Google Drive...');
    try {
      guardarConfiguracaoDriveSolo(
        driveClientIdInput,
        driveFolderInput,
        driveAutoSyncInput
      );
      await ligarContaGoogleDriveSolo(driveClientIdInput);
      setDriveConfig(obterConfiguracaoDriveSolo());
      setDriveStatusMsg('Google Drive ligado e sincronizado com sucesso.');
    } catch (err: any) {
      setDriveStatusMsg(`Erro: ${err?.message || 'Falha na autenticação'}`);
    }
  };

  const handleSincronizarAgoraDrive = async () => {
    setDriveStatusMsg('A sincronizar Caixa Negra e pendentes...');
    try {
      const enviadosFila = await sincronizarPendentesDrive();
      const token = await autenticarGoogleDrive(driveClientIdInput, false);
      const resBB = await sincronizarCaixaNegraComDrive(
        token,
        driveFolderInput || 'MotoAtlas_Logs',
        sessaoCaixaNegraAtiva?.sessionId
      );
      setDriveConfig(obterConfiguracaoDriveSolo());
      setDriveStatusMsg(
        `Sincronização concluída (${enviadosFila + resBB.sincronizadas} ficheiro(s) enviados).`
      );
    } catch (err: any) {
      setDriveStatusMsg(`Erro: ${err?.message || 'Falha ao sincronizar'}`);
    }
  };

  const handleListarGpxDrive = async () => {
    setCarregandoDriveFiles(true);
    try {
      const token = await autenticarGoogleDrive(driveClientIdInput, false);
      const files = await listarFicheirosGpxNoDrive(
        token,
        driveFolderInput || 'MotoAtlas_Logs'
      );
      setFicheirosGpxDrive(files);
    } catch (err: any) {
      setDriveStatusMsg(`Erro: ${err?.message || 'Não foi possível listar ficheiros'}`);
    } finally {
      setCarregandoDriveFiles(false);
    }
  };

  const handleCarregarGpxDoDrive = async (item: DriveGpxFileItem) => {
    try {
      const token = await autenticarGoogleDrive(driveClientIdInput, false);
      const xml = await descarregarConteudoGpxDrive(token, item.id);
      const rota = parseGPXParaRota(xml, item.name);
      if (rota) {
        aplicarTrilhoGuardado(rota);
        setModalConfigAberto(false);
      }
    } catch (err: any) {
      setDriveStatusMsg(`Erro: ${err?.message || 'Falha ao abrir GPX do Drive'}`);
    }
  };

  // Passo atual & seguinte no cockpit
  const passoAtual = rotaAtiva?.passos?.[indicePassoAtual] || null;
  const passoSeguinte = rotaAtiva?.passos?.[indicePassoAtual + 1] || null;
  const limiteVelocidadeAtual =
    passoAtual?.limiteViaKmh || infoViaAtual?.limiteKmh || 50;
  const excessoVelocidade = velocidadeKmh > limiteVelocidadeAtual + 5;

  // Distância e tempo restantes na rota ativa
  const { distanciaRestanteKm, tempoRestanteMin, etaCockpit } = useMemo(() => {
    if (!rotaAtiva) {
      return { distanciaRestanteKm: 0, tempoRestanteMin: 0, etaCockpit: null };
    }
    const passos = rotaAtiva.passos || [];
    let metrosRestantes = distanciaProxManobraM;
    for (let i = indicePassoAtual + 1; i < passos.length; i++) {
      metrosRestantes += passos[i].distanciaMetros || 0;
    }
    const kmRest = Math.max(0.1, Number((metrosRestantes / 1000).toFixed(1)));
    const ratio =
      rotaAtiva.distanciaKm > 0 ? Math.min(1, kmRest / rotaAtiva.distanciaKm) : 1;
    const minRest = Math.max(1, Math.round(rotaAtiva.tempoEstimadoMin * ratio));
    const eta = new Date(Date.now() + minRest * 60_000).toLocaleTimeString('pt-PT', {
      hour: '2-digit',
      minute: '2-digit',
    });
    return { distanciaRestanteKm: kmRest, tempoRestanteMin: minRest, etaCockpit: eta };
  }, [rotaAtiva, indicePassoAtual, distanciaProxManobraM]);

  const formatarDistanciaCurta = (metros: number): string => {
    if (metros >= 1000) return `${(metros / 1000).toFixed(1)} km`;
    return `${Math.max(10, Math.round(metros / 10) * 10)} m`;
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#050810] text-slate-100 select-none flex flex-col">
      {/* SPLASH SCREEN */}
      {mostrarSplash && (
        <div className="fixed inset-0 z-[9999] bg-[#050810] flex flex-col items-center justify-center p-6 text-center">
          <MotoBrandLogo marcaId={marcaMotaId} size="lg" />
          <h1
            className="mt-5 text-3xl sm:text-4xl font-black tracking-tight"
            style={{ color: marcaAtual.corPrimaria }}
          >
            MOTOATLAS 3
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm font-bold text-slate-400">
            {marcaAtual.lema}
          </p>
          <div className="mt-6 flex items-center gap-2 text-xs font-extrabold text-sky-400">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
            <span>Cockpit v3.0.1 • Caixa Negra Forense & PMTiles Offline</span>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODO 1: PLANEAMENTO & COCKPIT DE PARTIDA
      ===================================================================== */}
      {vista === 'planeamento' && (
        <div className="flex flex-col h-full w-full">
          {/* Barra Superior Compacta */}
          <header className="bg-[#090d16] border-b border-white/10 px-3 py-2 flex items-center justify-between gap-2 shrink-0 z-20">
            <div className="flex items-center gap-2.5 min-w-0">
              <MotoBrandLogo marcaId={marcaMotaId} size="sm" />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-black text-sm sm:text-base tracking-tight text-white truncate">
                    MotoAtlas 3
                  </span>
                  <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-400/30">
                    v3.0.1
                  </span>
                </div>
                <div className="text-[11px] font-semibold text-slate-400 truncate">
                  {posicaoMoto
                    ? `GPS Ativo • ${velocidadeKmh} km/h${
                        regioesOffline.length > 0 ? ` • Offline (${regioesOffline.length} reg.)` : ''
                      }`
                    : gpsErroMsg || 'A obter sinal GPS...'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => handleIniciarCockpit(true)}
                className="bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border border-sky-400/40 px-2.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5"
                title="Arrancar em modo Condução Livre com Caixa Negra"
              >
                <Compass className="w-4 h-4" />
                <span className="hidden sm:inline">Condução Livre</span>
              </button>

              <button
                type="button"
                onClick={() => setModalCaixaNegraAberto(true)}
                className={`px-2.5 py-2 rounded-xl text-xs font-extrabold border flex items-center gap-1.5 ${
                  gravandoCaixaNegra
                    ? 'bg-rose-600/30 border-rose-400 text-rose-200 animate-pulse'
                    : 'bg-[#101624] border-white/10 text-slate-300 hover:bg-white/5'
                }`}
                title="Caixa Negra & Viagens Gravadas"
              >
                <HardDrive className="w-4 h-4" />
                <span className="tabular-nums">{historicoViagens.length}</span>
              </button>

              <button
                type="button"
                onClick={() => setModalConfigAberto(true)}
                className="bg-[#101624] hover:bg-white/10 text-slate-200 border border-white/10 p-2 rounded-xl"
                title="Definições, Mapas Offline & Google Drive"
              >
                <Settings className="w-4 h-4" />
              </button>
            </div>
          </header>

          {/* Área Principal: Painel Esquerdo + Mapa Interativo */}
          <div className="flex-1 flex flex-col lg:flex-row overflow-hidden relative">
            {/* Painel de Pesquisa e Seleção de Rota */}
            <aside className="w-full lg:w-[410px] xl:w-[440px] bg-[#090d16] border-b lg:border-b-0 lg:border-r border-white/10 flex flex-col max-h-[54vh] lg:max-h-none z-10 shrink-0">
              {/* Barra de Pesquisa de Destino + Importação GPX */}
              <div className="p-3 border-b border-white/10 space-y-2 bg-[#0b101d]">
                <div className="relative flex items-center gap-1.5">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={queryDestino}
                      onChange={(e) => setQueryDestino(e.target.value)}
                      placeholder="Para onde vamos? (ou toque longo no mapa)"
                      className="w-full bg-[#101624] border border-white/15 focus:border-sky-400 rounded-xl pl-9 pr-8 py-2.5 text-xs sm:text-sm font-bold text-white placeholder-slate-400 outline-none"
                    />
                    {queryDestino && (
                      <button
                        type="button"
                        onClick={() => {
                          setQueryDestino('');
                          setSugestoesDestino([]);
                          setDestino(null);
                          setParagemIntermedia(null);
                          setRotas([]);
                          setDecisaoIA(null);
                        }}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <label
                    className="bg-[#101624] hover:bg-white/10 border border-white/15 text-amber-300 px-2.5 py-2.5 rounded-xl text-xs font-extrabold cursor-pointer flex items-center gap-1 shrink-0"
                    title="Importar ficheiro GPX, KML ou KMZ"
                  >
                    <Upload className="w-4 h-4" />
                    <span>GPX</span>
                    <input
                      type="file"
                      accept=".gpx,.kml,.kmz"
                      onChange={handleImportarFicheiroTrilho}
                      className="hidden"
                    />
                  </label>
                </div>

                {/* Paragem Intermédia Ativa */}
                {paragemIntermedia && (
                  <div className="flex items-center justify-between bg-cyan-950/60 border border-cyan-400/40 rounded-lg px-2.5 py-1 text-[11px] font-bold text-cyan-200">
                    <span className="truncate">📍 Paragem: {paragemIntermedia.nome}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setParagemIntermedia(null);
                        if (origem && destino) {
                          executarCalculoRotas(origem, destino, null);
                        }
                      }}
                      className="text-cyan-300 hover:text-white ml-2"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {/* Sugestões de Pesquisa */}
                {(sugestoesDestino.length > 0 || pesquisandoLocal) && (
                  <div className="bg-[#101624] border border-white/15 rounded-xl divide-y divide-white/10 max-h-48 overflow-y-auto shadow-2xl">
                    {pesquisandoLocal && (
                      <div className="px-3 py-2 text-xs text-slate-400 font-bold">
                        A pesquisar locais...
                      </div>
                    )}
                    {sugestoesDestino.map((item, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => selecionarDestinoETracar(item)}
                        className="w-full text-left px-3 py-2 hover:bg-white/10 transition-colors flex items-start gap-2"
                      >
                        <MapPin className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-white truncate">
                            {item.nome}
                          </div>
                          {item.subtitulo && (
                            <div className="text-[11px] text-slate-400 truncate">
                              {item.subtitulo}
                            </div>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Conteúdo do Painel: Seletor de Rotas IA ou Estado Inicial */}
              <div className="flex-1 overflow-y-auto">
                {carregandoRotas ? (
                  <div className="p-6 flex flex-col items-center justify-center text-center space-y-2">
                    <RefreshCw className="w-7 h-7 text-sky-400 animate-spin" />
                    <div className="text-sm font-extrabold text-white">
                      A calcular rotas e telemetria...
                    </div>
                    <div className="text-xs text-slate-400">
                      A cruzar OSRM, Valhalla Motorcycle, Radares SINCRO e Pontos Negros ANSR
                    </div>
                  </div>
                ) : rotas.length > 0 ? (
                  <AiRouteSelector
                    modoAtivo={modoNavegacao}
                    onChangeModo={handleChangeModoNavegacao}
                    perfilCondutor={perfilCondutor}
                    onChangePerfilCondutor={handleChangePerfilCondutor}
                    decisaoIA={decisaoIA}
                    carregandoIA={carregandoIA}
                    rotaSelecionada={rotaAtiva || undefined}
                    autonomiaRestanteKm={autonomiaRestanteKm}
                    onIniciarNavegacao={() => handleIniciarCockpit(true)}
                    onOuvirResumoIA={() => {
                      if (decisaoIA) {
                        falarComIntercom(decisaoIA.justificacao, true, voiceURI, true);
                      } else if (rotaAtiva) {
                        falarComIntercom(
                          `${rotaAtiva.resumo}, ${rotaAtiva.distanciaKm} quilómetros, duração estimada ${formatarDuracaoHorasMin(
                            rotaAtiva.tempoEstimadoMin
                          )}.`,
                          true,
                          voiceURI,
                          true
                        );
                      }
                    }}
                  />
                ) : (
                  <div className="p-4 space-y-3">
                    {/* Seletor Rápido de Perfil do Condutor */}
                    <div className="bg-[#101624] border border-white/10 rounded-2xl p-3 space-y-2">
                      <div className="text-xs font-extrabold text-slate-300 flex items-center justify-between">
                        <span>Perfil de Condução Ativo</span>
                        <span className="text-sky-400">
                          {PERFIS_CONDUTOR_CONFIG[perfilCondutor].icone}{' '}
                          {PERFIS_CONDUTOR_CONFIG[perfilCondutor].nome}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['urban', 'standard', 'touring'] as PerfilCondutorMota[]).map((pId) => {
                          const cfg = PERFIS_CONDUTOR_CONFIG[pId];
                          const ativo = perfilCondutor === pId;
                          return (
                            <button
                              key={pId}
                              type="button"
                              onClick={() => setPerfilCondutor(pId)}
                              className={`py-2 px-2 rounded-xl text-xs font-extrabold border transition-all ${
                                ativo
                                  ? 'bg-sky-500 text-slate-950 border-sky-300'
                                  : 'bg-[#090d16] text-slate-300 border-white/10 hover:bg-white/5'
                              }`}
                            >
                              {cfg.icone} {cfg.nome}
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-[11px] text-slate-400 leading-snug">
                        {PERFIS_CONDUTOR_CONFIG[perfilCondutor].descricao}
                      </p>
                    </div>

                    {/* Trilhos GPX/KML Guardados */}
                    {trilhosGuardados.length > 0 && (
                      <div className="bg-[#101624] border border-white/10 rounded-2xl p-3 space-y-2">
                        <div className="text-xs font-extrabold text-amber-300">
                          🗺️ Trilhos GPX / KML Guardados
                        </div>
                        <div className="space-y-1.5">
                          {trilhosGuardados.slice(0, 4).map((t) => (
                            <div
                              key={t.id}
                              className="flex items-center justify-between bg-[#090d16] border border-white/10 rounded-xl px-2.5 py-2"
                            >
                              <button
                                type="button"
                                onClick={() => aplicarTrilhoGuardado(t)}
                                className="text-left min-w-0 flex-1"
                              >
                                <div className="text-xs font-extrabold text-white truncate">
                                  {t.nome}
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  {t.distanciaKm} km • {t.dataImportacao}
                                </div>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setTrilhosGuardados((prev) =>
                                    prev.filter((x) => x.id !== t.id)
                                  )
                                }
                                className="text-slate-500 hover:text-rose-400 p-1"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Botão Grande Condução Livre */}
                    <button
                      type="button"
                      onClick={() => handleIniciarCockpit(true)}
                      className="w-full bg-gradient-to-r from-sky-500 to-cyan-400 hover:from-sky-400 hover:to-cyan-300 text-slate-950 font-black text-sm py-3.5 px-4 rounded-2xl shadow-lg flex items-center justify-center gap-2"
                    >
                      <Navigation className="w-5 h-5" />
                      <span>Arrancar em Condução Livre + Caixa Negra</span>
                    </button>
                  </div>
                )}
              </div>
            </aside>

            {/* Mapa Vetorial Principal */}
            <main className="flex-1 relative h-full min-h-[260px]">
              <FreeRideView
                origem={origem}
                posicaoMoto={posicaoMoto}
                headingGraus={headingGraus}
                modoHeadingUp={false}
                paragemIntermedia={paragemIntermedia}
                destino={destino}
                rotas={rotas}
                rotaAtivaId={rotaAtiva?.id}
                listaRadares={todosRadares}
                incidentesTransito={todosIncidentes}
                mostrarTransito={mostrarTransito}
                tomtomApiKey={tomtomApiKey}
                onSelectRota={(id) => setRotaAtivaId(id)}
                onMapLongPress={(lat, lng) => setPontoLongPressPendente({ lat, lng })}
                pontoLongPressPendente={pontoLongPressPendente}
                estiloMapa={estiloMapa}
                perspetivaMapa={perspetivaMapa}
                mostrarPontosNegros={mostrarPontosNegros}
                mostrarRadares={mostrarRadares}
                seguirMoto={seguirMoto}
                onUserDragMap={() => setSeguirMoto(false)}
                offlineMapVersion={offlineMapVersion}
                corRotaFluorescente={corRotaFluorescente}
                rotaComCongestionamento={
                  rotaAtiva?.nivelTransito === 'parado' || rotaAtiva?.nivelTransito === 'lento'
                }
                onRemoverRadarPessoal={handleRemoverRadarPessoal}
              />

              {/* Cartão de Confirmação de Toque Longo (1s) no Mapa */}
              {pontoLongPressPendente && (
                <div className="absolute bottom-4 left-4 right-4 sm:left-auto sm:right-4 sm:w-80 bg-[#090d16]/95 border border-amber-400/70 rounded-2xl p-3 shadow-2xl z-20 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-amber-300">
                      📍 Ponto Selecionado no Mapa
                    </span>
                    <button
                      type="button"
                      onClick={() => setPontoLongPressPendente(null)}
                      className="text-slate-400 hover:text-white"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="text-[11px] text-slate-300 tabular-nums">
                    Lat: {pontoLongPressPendente.lat.toFixed(5)} • Lng:{' '}
                    {pontoLongPressPendente.lng.toFixed(5)}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        selecionarDestinoETracar({
                          nome: `Ponto Mapa (${pontoLongPressPendente.lat.toFixed(4)}, ${pontoLongPressPendente.lng.toFixed(4)})`,
                          lat: pontoLongPressPendente.lat,
                          lng: pontoLongPressPendente.lng,
                          offRoad: true,
                        })
                      }
                      className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs py-2 rounded-xl"
                    >
                      Ir para aqui
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const novoRadar: RadarSINCRO = {
                          id: `pessoal_${Date.now()}`,
                          via: 'Mapa',
                          local: 'Radar marcado manualmente no mapa',
                          tipo: 'pessoal',
                          limiteKmh: 80,
                          lat: pontoLongPressPendente.lat,
                          lng: pontoLongPressPendente.lng,
                          raioAlertaMetros: 550,
                        };
                        setRadaresPessoais((prev) => [novoRadar, ...prev]);
                        setPontoLongPressPendente(null);
                      }}
                      className="bg-purple-600 hover:bg-purple-500 text-white font-extrabold text-xs py-2 rounded-xl"
                    >
                      📷 Guardar Radar
                    </button>
                  </div>
                </div>
              )}

              {/* Controlos Flutuantes do Mapa (Planeamento) */}
              <div className="absolute top-3 right-3 flex flex-col gap-2 z-10">
                <button
                  type="button"
                  onClick={() => setSeguirMoto(true)}
                  className={`p-2.5 rounded-xl border shadow-lg ${
                    seguirMoto
                      ? 'bg-sky-500 text-slate-950 border-sky-300'
                      : 'bg-[#090d16]/90 text-white border-white/15'
                  }`}
                  title="Centrar na minha localização"
                >
                  <Crosshair className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setEstiloMapa((prev) =>
                      prev === 'noite' ? 'dia' : prev === 'dia' ? 'carta_militar' : 'noite'
                    )
                  }
                  className="p-2.5 rounded-xl bg-[#090d16]/90 text-amber-300 border border-white/15 shadow-lg"
                  title="Alternar Tema (Noite / Dia / Carta Militar)"
                >
                  {estiloMapa === 'noite' ? (
                    <Moon className="w-5 h-5" />
                  ) : estiloMapa === 'dia' ? (
                    <Sun className="w-5 h-5" />
                  ) : (
                    <MapIcon className="w-5 h-5" />
                  )}
                </button>
              </div>
            </main>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODO 2: COCKPIT MOTORSPORT DE NAVEGAÇÃO EM TEMPO REAL
      ===================================================================== */}
      {vista === 'cockpit' && (
        <div className="relative w-full h-full flex flex-col bg-[#050810]">
          {/* MAPA FULLSCREEN 60FPS */}
          <div className="absolute inset-0 z-0">
            <FreeRideView
              origem={origem}
              posicaoMoto={posicaoMoto}
              headingGraus={headingGraus}
              modoHeadingUp={modoHeadingUp}
              paragemIntermedia={paragemIntermedia}
              destino={destino}
              rotas={rotas}
              rotaAtivaId={rotaAtiva?.id}
              listaRadares={todosRadares}
              incidentesTransito={todosIncidentes}
              mostrarTransito={mostrarTransito}
              tomtomApiKey={tomtomApiKey}
              onSelectRota={(id) => setRotaAtivaId(id)}
              onMapLongPress={(lat, lng) => setPontoLongPressPendente({ lat, lng })}
              pontoLongPressPendente={pontoLongPressPendente}
              estiloMapa={estiloMapa}
              perspetivaMapa={perspetivaMapa}
              mostrarPontosNegros={mostrarPontosNegros}
              mostrarRadares={mostrarRadares}
              seguirMoto={seguirMoto}
              onUserDragMap={() => setSeguirMoto(false)}
              offlineMapVersion={offlineMapVersion}
              soMapaExpandido={!cockpitEcrãGigante}
              corRotaFluorescente={corRotaFluorescente}
              rotaComCongestionamento={
                rotaAtiva?.nivelTransito === 'parado' || rotaAtiva?.nivelTransito === 'lento'
              }
              onRemoverRadarPessoal={handleRemoverRadarPessoal}
              manobraFocada={manobraFocada}
            />
          </div>

          {/* CABEÇALHO DE MANOBRA TURN-BY-TURN (ALTO CONTRASTE / LUZ SOLAR) */}
          {passoAtual ? (
            <div
              className={`relative z-20 mx-2 mt-2 rounded-2xl border-2 shadow-2xl transition-all ${
                cockpitEcrãGigante
                  ? 'bg-[#e8ece4] text-zinc-950 border-zinc-950 p-3.5'
                  : 'bg-[#090d16]/95 backdrop-blur-md text-white border-sky-400/50 p-3'
              }`}
            >
              <div className="flex items-center gap-3">
                {/* Seta de Manobra Ampliada */}
                <div
                  className={`rounded-2xl flex items-center justify-center shrink-0 ${
                    cockpitEcrãGigante
                      ? 'w-24 h-24 bg-zinc-950 text-amber-300'
                      : 'w-16 h-16 bg-[#101624] border border-white/15'
                  }`}
                >
                  <ManeuverArrow
                    tipoManobra={passoAtual.tipoManobra}
                    modificador={passoAtual.modificador}
                    saidaRotunda={passoAtual.saidaRotunda}
                    anguloSaidaRotunda={passoAtual.anguloSaidaRotunda}
                    className={
                      cockpitEcrãGigante
                        ? 'w-20 h-20 text-amber-300'
                        : 'w-12 h-12 text-sky-300'
                    }
                    strokeWidth={cockpitEcrãGigante ? 3.5 : 2.8}
                    corDestaqueRotunda="#fbbf24"
                    invertido={false}
                  />
                </div>

                {/* Distância + Rua + Lane Guidance */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline gap-2 flex-wrap tabular-nums">
                    <span
                      className={`font-black tracking-tight leading-none ${
                        cockpitEcrãGigante
                          ? 'text-4xl sm:text-5xl text-zinc-950'
                          : 'text-2xl sm:text-3xl text-amber-400'
                      }`}
                    >
                      {formatarDistanciaCurta(distanciaProxManobraM)}
                    </span>
                    <span
                      className={`text-xs sm:text-sm font-extrabold truncate ${
                        cockpitEcrãGigante ? 'text-zinc-800' : 'text-slate-300'
                      }`}
                    >
                      {passoAtual.instrucao}
                    </span>
                  </div>

                  <div
                    className={`font-black truncate mt-1 ${
                      cockpitEcrãGigante
                        ? 'text-xl sm:text-2xl text-zinc-900'
                        : 'text-base sm:text-lg text-white'
                    }`}
                  >
                    {passoAtual.rua}
                  </div>

                  {passoAtual.faixas && passoAtual.faixas.length > 1 && (
                    <div className="mt-1.5">
                      <LaneGuidanceBar
                        faixas={passoAtual.faixas}
                        grande={cockpitEcrãGigante}
                        invertido={cockpitEcrãGigante}
                      />
                    </div>
                  )}
                </div>

                {/* Botão Pré-visualizar Próxima Curva */}
                <button
                  type="button"
                  onClick={() => {
                    setSeguirMoto(false);
                    setManobraFocada({
                      lat: passoAtual.coordenada[0],
                      lng: passoAtual.coordenada[1],
                      instrucao: passoAtual.instrucao,
                      trigger: Date.now(),
                    });
                  }}
                  className={`px-2.5 py-2 rounded-xl font-extrabold text-xs shrink-0 border ${
                    cockpitEcrãGigante
                      ? 'bg-zinc-900 text-amber-300 border-zinc-950'
                      : 'bg-[#101624] text-sky-300 border-white/15'
                  }`}
                >
                  Próx. Curva
                </button>
              </div>

              {/* Barra de Próxima Manobra Sequencial */}
              {passoSeguinte && (
                <div
                  className={`mt-2 pt-1.5 border-t flex items-center gap-2 text-xs font-extrabold ${
                    cockpitEcrãGigante
                      ? 'border-zinc-400 text-zinc-800'
                      : 'border-white/10 text-slate-300'
                  }`}
                >
                  <span>Depois:</span>
                  <ManeuverArrow
                    tipoManobra={passoSeguinte.tipoManobra}
                    modificador={passoSeguinte.modificador}
                    saidaRotunda={passoSeguinte.saidaRotunda}
                    className="w-4 h-4"
                  />
                  <span className="truncate">
                    {passoSeguinte.instrucao} ({passoSeguinte.rua})
                  </span>
                </div>
              )}
            </div>
          ) : (
            /* Barra Superior em Modo Condução Livre */
            <div className="relative z-20 mx-2 mt-2 bg-[#090d16]/92 backdrop-blur-md border border-white/15 rounded-2xl px-3.5 py-2.5 flex items-center justify-between shadow-xl">
              <div className="flex items-center gap-2.5 min-w-0">
                <MotoBrandLogo marcaId={marcaMotaId} size="sm" />
                <div className="min-w-0">
                  <div className="text-xs font-black text-sky-400 uppercase tracking-wider">
                    Condução Livre • {grausParaPontoCardeal(headingGraus)} ({Math.round(headingGraus)}°)
                  </div>
                  <div className="text-sm sm:text-base font-black text-white truncate">
                    {infoViaAtual?.nomeVia || 'A monitorizar via, radares e pontos negros'}
                  </div>
                </div>
              </div>
              {meteoAtual && (
                <div className="text-right shrink-0 tabular-nums">
                  <div className="text-sm font-black text-amber-400">
                    {Math.round(meteoAtual.tempC)}°C
                  </div>
                  <div className="text-[10px] font-bold text-slate-400">
                    💨 {Math.round(meteoAtual.windKmh)} km/h
                  </div>
                </div>
              )}
            </div>
          )}

          {/* BANNER DE ALERTA CRÍTICO (RADAR / PONTO NEGRO / RECÁLCULO) */}
          {alertaBannerAtivo && (
            <div
              className={`relative z-30 mx-2 mt-2 rounded-2xl px-4 py-3 border-2 shadow-2xl flex items-center justify-between ${
                alertaBannerAtivo.tipo === 'radar'
                  ? 'bg-amber-950/95 border-amber-400 text-amber-100'
                  : 'bg-rose-950/95 border-rose-400 text-rose-100'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <AlertTriangle className="w-6 h-6 shrink-0 text-amber-300" />
                <div className="min-w-0">
                  <div className="text-sm font-black truncate">{alertaBannerAtivo.titulo}</div>
                  <div className="text-xs font-semibold truncate opacity-90">
                    {alertaBannerAtivo.subtitulo}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAlertaBannerAtivo(null)}
                className="p-1 opacity-75 hover:opacity-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* LISTA FLUTUANTE DE POIs NA ROTA (GASOLINA / CAFÉ) */}
          {tipoPoiAberto && (
            <div className="relative z-30 mx-2 mt-2 bg-[#090d16]/95 border border-amber-400/50 rounded-2xl p-3 shadow-2xl max-h-56 overflow-y-auto">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-black text-amber-300">
                  {tipoPoiAberto === 'combustivel'
                    ? '⛽ Postos de Combustível na Rota'
                    : '☕ Cafés & Paragens na Rota'}
                </span>
                <button
                  type="button"
                  onClick={() => setTipoPoiAberto(null)}
                  className="text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {carregandoPois ? (
                <div className="text-xs text-slate-400 font-bold py-2">
                  A procurar paragens junto ao trajeto...
                </div>
              ) : poisEncontrados.length === 0 ? (
                <div className="text-xs text-slate-400 py-2">
                  Nenhuma paragem encontrada nas proximidades imediatas.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {poisEncontrados.map((poi, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => handleAdicionarParagemPoi(poi)}
                      className="w-full text-left bg-[#101624] hover:bg-white/10 border border-white/10 rounded-xl px-3 py-2 flex items-center justify-between"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-white truncate">
                          {poi.nome}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {poi.subtitulo}
                        </div>
                      </div>
                      <span className="text-[11px] font-black text-emerald-400 ml-2 shrink-0">
                        + Paragem
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* BOTÕES TÁTICOS LATERAIS NO COCKPIT */}
          <div className="relative z-20 ml-auto mr-2 mt-auto mb-2 flex flex-col gap-2">
            {!seguirMoto && (
              <button
                type="button"
                onClick={() => {
                  setSeguirMoto(true);
                  setManobraFocada(null);
                }}
                className="bg-sky-500 text-slate-950 font-black text-xs px-3 py-2.5 rounded-xl shadow-xl border border-sky-200 flex items-center gap-1.5"
              >
                <Crosshair className="w-4 h-4" />
                <span>Recentrar</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleMarcarRadarNaPosicaoAtual}
              className="bg-[#090d16]/90 hover:bg-purple-950 text-purple-300 border border-purple-400/50 p-3 rounded-xl shadow-xl"
              title="Guardar Radar Pessoal na posição atual"
            >
              <Camera className="w-5 h-5" />
            </button>

            {rotaAtiva && (
              <>
                <button
                  type="button"
                  onClick={() => handleProcurarPoisRota('combustivel')}
                  className="bg-[#090d16]/90 hover:bg-amber-950 text-amber-300 border border-amber-400/40 p-3 rounded-xl shadow-xl"
                  title="Gasolina na Rota"
                >
                  <Fuel className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleProcurarPoisRota('cafe')}
                  className="bg-[#090d16]/90 hover:bg-cyan-950 text-cyan-300 border border-cyan-400/40 p-3 rounded-xl shadow-xl"
                  title="Café / Descanso na Rota"
                >
                  <Coffee className="w-5 h-5" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setCockpitEcraGigante((v) => !v)}
              className={`p-3 rounded-xl border shadow-xl ${
                cockpitEcrãGigante
                  ? 'bg-amber-400 text-slate-950 border-amber-200'
                  : 'bg-[#090d16]/90 text-white border-white/15'
              }`}
              title="Alternar Modo Ecrã Gigante (+30% tipografia / alto contraste)"
            >
              {cockpitEcrãGigante ? (
                <Minimize2 className="w-5 h-5" />
              ) : (
                <Maximize2 className="w-5 h-5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                if (vozAtiva) limparFilaVoz();
                setVozAtiva((v) => !v);
              }}
              className={`p-3 rounded-xl border shadow-xl ${
                vozAtiva
                  ? 'bg-[#090d16]/90 text-emerald-400 border-emerald-400/40'
                  : 'bg-rose-950/90 text-rose-300 border-rose-400/40'
              }`}
              title="Ativar / Silenciar Voz Intercomunicador"
            >
              {vozAtiva ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
            </button>
          </div>

          {/* PAINEL INFERIOR DE TELEMETRIA MOTORSPORT (VELOCIDADE + LIMITE + LEAN + ETA) */}
          <div className="relative z-20 mx-2 mb-2 bg-[#090d16]/95 backdrop-blur-md border border-white/15 rounded-2xl p-2.5 sm:p-3 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              {/* Velocímetro Digital + Sinal de Limite */}
              <div className="flex items-center gap-2.5 tabular-nums">
                <div
                  className={`px-3 py-1.5 rounded-xl border ${
                    excessoVelocidade
                      ? 'bg-rose-600/30 border-rose-400 text-rose-200'
                      : 'bg-[#101624] border-white/10 text-white'
                  }`}
                >
                  <div
                    className={`font-black leading-none ${
                      cockpitEcrãGigante ? 'text-4xl sm:text-5xl' : 'text-3xl sm:text-4xl'
                    }`}
                  >
                    {velocidadeKmh}
                  </div>
                  <div className="text-[10px] font-extrabold text-slate-400 uppercase mt-0.5">
                    km/h
                  </div>
                </div>

                {/* Sinal Circular de Limite da Via */}
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-white border-4 border-red-600 flex items-center justify-center shadow-md shrink-0">
                  <span className="text-zinc-950 font-black text-base sm:text-lg leading-none">
                    {limiteVelocidadeAtual}
                  </span>
                </div>

                {/* Ângulo de Inclinação (Lean Angle) se ativo */}
                {leanSensorAtivo && inclinacaoGraus !== null && (
                  <button
                    type="button"
                    onClick={() => leanSensor.calibrarZero()}
                    className="bg-[#101624] border border-sky-400/30 rounded-xl px-2.5 py-1.5 text-center"
                    title="Toca para calibrar 0°"
                  >
                    <div className="text-base sm:text-lg font-black text-sky-300 leading-none">
                      {Math.abs(Math.round(inclinacaoGraus))}°
                    </div>
                    <div className="text-[9px] font-bold text-slate-400 mt-0.5">
                      {inclinacaoGraus < -1 ? 'ESQ' : inclinacaoGraus > 1 ? 'DIR' : 'INCL'}
                    </div>
                  </button>
                )}
              </div>

              {/* Centro: ETA / Distância Restante / Autonomia */}
              <div className="text-center min-w-0 flex-1 tabular-nums">
                {rotaAtiva ? (
                  <>
                    <div
                      className={`font-black text-emerald-400 leading-tight ${
                        cockpitEcrãGigante ? 'text-xl sm:text-2xl' : 'text-base sm:text-lg'
                      }`}
                    >
                      {formatarDuracaoHorasMin(tempoRestanteMin)}
                    </div>
                    <div className="text-xs font-extrabold text-slate-300 truncate">
                      {distanciaRestanteKm} km • Chegada {etaCockpit}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="text-sm font-black text-white">
                      Autonomia: {Math.round(autonomiaRestanteKm)} km
                    </div>
                    <div className="text-[11px] font-bold text-slate-400">
                      {altitudeM !== null ? `Alt. ${Math.round(altitudeM)} m` : 'Caixa Negra Ativa'}
                    </div>
                  </>
                )}
              </div>

              {/* Direita: Indicador Caixa Negra + Botão Terminar */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    gravandoCaixaNegra
                      ? terminarGravacaoCaixaNegra()
                      : iniciarGravacaoCaixaNegra()
                  }
                  className={`px-2.5 py-2.5 rounded-xl border text-xs font-black flex items-center gap-1.5 ${
                    gravandoCaixaNegra
                      ? 'bg-rose-600/25 border-rose-400 text-rose-200'
                      : 'bg-[#101624] border-white/15 text-slate-300'
                  }`}
                  title="Gravação Caixa Negra Forense"
                >
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      gravandoCaixaNegra ? 'bg-rose-500 animate-ping' : 'bg-slate-500'
                    }`}
                  />
                  <span className="hidden sm:inline tabular-nums">
                    {gravandoCaixaNegra ? `${pontosGravadosCount} pts` : 'REC'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleTerminarCockpit}
                  className="bg-rose-600 hover:bg-rose-500 text-white font-black text-xs sm:text-sm px-3.5 py-2.5 rounded-xl shadow-lg"
                >
                  Sair
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL: CAIXA NEGRA FORENSE & HISTÓRICO DE VIAGENS
      ===================================================================== */}
      {modalCaixaNegraAberto && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3">
          <div className="bg-[#090d16] border border-white/15 rounded-2xl w-full max-w-xl max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <HardDrive className="w-5 h-5 text-rose-400" />
                <h2 className="font-black text-base text-white">
                  Caixa Negra Forense v3.1.0
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalCaixaNegraAberto(false)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-3">
              {/* Controlo de Gravação Manual */}
              <div className="bg-[#101624] border border-white/10 rounded-xl p-3 flex items-center justify-between">
                <div>
                  <div className="text-xs font-black text-white">
                    {gravandoCaixaNegra
                      ? `A gravar telemetria (${pontosGravadosCount} pontos)`
                      : 'Gravação em standby'}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Regista GPS, velocidade, inclinação, meteo, trânsito e alertas
                  </div>
                </div>
                {gravandoCaixaNegra ? (
                  <button
                    type="button"
                    onClick={terminarGravacaoCaixaNegra}
                    className="bg-rose-600 hover:bg-rose-500 text-white font-black text-xs px-3 py-2 rounded-xl flex items-center gap-1.5"
                  >
                    <Square className="w-3.5 h-3.5" />
                    <span>Parar & Guardar</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => iniciarGravacaoCaixaNegra()}
                    className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs px-3 py-2 rounded-xl flex items-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Gravar Agora</span>
                  </button>
                )}
              </div>

              {/* Lista de Viagens Gravadas */}
              {historicoViagens.length === 0 ? (
                <div className="text-center py-8 text-xs text-slate-400">
                  Ainda não existem viagens gravadas na Caixa Negra local.
                </div>
              ) : (
                <div className="space-y-2">
                  {historicoViagens.map((v) => (
                    <div
                      key={v.id}
                      className="bg-[#101624] border border-white/10 rounded-xl p-3 space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-black text-white truncate">
                            {v.nome}
                          </div>
                          <div className="text-[11px] text-slate-400 tabular-nums">
                            {v.distanciaKm} km • {formatarDuracaoHorasMin(v.duracaoMin)} • Méd{' '}
                            {v.velocidadeMediaKmh} km/h • Máx {v.velocidadeMaxKmh} km/h
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => descarregarFicheiroGPX(v)}
                            className="bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border border-sky-400/30 px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold flex items-center gap-1"
                            title="Exportar ficheiro GPX para MotoAtlas Replay"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>GPX</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setHistoricoViagens((prev) => prev.filter((x) => x.id !== v.id))
                            }
                            className="text-slate-500 hover:text-rose-400 p-1.5"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL: DEFINIÇÕES, MAPAS OFFLINE PMTILES, GOOGLE DRIVE & GARAGEM
      ===================================================================== */}
      {modalConfigAberto && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3">
          <div className="bg-[#090d16] border border-white/15 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            {/* Topo Modal */}
            <div className="p-4 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sliders className="w-5 h-5 text-sky-400" />
                <h2 className="font-black text-base text-white">
                  Configuração MotoAtlas 3
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalConfigAberto(false)}
                className="text-slate-400 hover:text-white p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Separadores */}
            <div className="flex border-b border-white/10 bg-[#050810] px-2 pt-2 gap-1 overflow-x-auto shrink-0">
              {(
                [
                  { id: 'geral', label: 'APIs & Voz' },
                  { id: 'mapas', label: 'Mapas Offline' },
                  { id: 'drive', label: 'Google Drive' },
                  { id: 'garagem', label: 'Mota & Sensores' },
                  { id: 'habitos', label: 'Hábitos IA' },
                ] as Array<{ id: AbaConfig; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setAbaConfig(tab.id)}
                  className={`px-3 py-2 rounded-t-xl text-xs font-extrabold whitespace-nowrap border-t border-x ${
                    abaConfig === tab.id
                      ? 'bg-[#090d16] text-sky-300 border-white/15'
                      : 'bg-transparent text-slate-400 border-transparent hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Conteúdo da Aba */}
            <div className="p-4 overflow-y-auto space-y-4 text-xs">
              {abaConfig === 'geral' && (
                <>
                  <div className="space-y-2">
                    <label className="block font-extrabold text-slate-300">
                      Chave API Google Gemini (Copiloto IA Waze)
                    </label>
                    <input
                      type="password"
                      value={geminiApiKey}
                      onChange={(e) => setGeminiApiKey(e.target.value)}
                      placeholder="AIzaSy..."
                      className="w-full bg-[#101624] border border-white/15 rounded-xl px-3 py-2 text-white"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="block font-extrabold text-slate-300">
                      Chave API TomTom Traffic (Trânsito em Tempo Real)
                    </label>
                    <input
                      type="password"
                      value={tomtomApiKey}
                      onChange={(e) => setTomtomApiKey(e.target.value)}
                      placeholder="Chave TomTom..."
                      className="w-full bg-[#101624] border border-white/15 rounded-xl px-3 py-2 text-white"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="block font-extrabold text-slate-300">
                      Chave API Google Places (Pesquisa Avançada de POIs)
                    </label>
                    <input
                      type="password"
                      value={googlePlacesKey}
                      onChange={(e) => setGooglePlacesKey(e.target.value)}
                      placeholder="Opcional (fallback Nominatim OSM gratuito)"
                      className="w-full bg-[#101624] border border-white/15 rounded-xl px-3 py-2 text-white"
                    />
                  </div>

                  <div className="space-y-2 pt-2 border-t border-white/10">
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-slate-300">
                        Voz Intercomunicador Bluetooth (PT-PT)
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          falarComIntercom(
                            'Teste de áudio para intercomunicador MotoAtlas 3.',
                            true,
                            voiceURI,
                            true
                          )
                        }
                        className="bg-sky-500/20 text-sky-300 border border-sky-400/40 px-2.5 py-1 rounded-lg font-extrabold"
                      >
                        🔊 Testar Voz
                      </button>
                    </div>
                    <select
                      value={voiceURI}
                      onChange={(e) => setVoiceURI(e.target.value)}
                      className="w-full bg-[#101624] border border-white/15 rounded-xl px-3 py-2 text-white"
                    >
                      {vozesDisponiveis.length === 0 && (
                        <option value="">Voz Padrão Português</option>
                      )}
                      {vozesDisponiveis.map((v) => (
                        <option key={v.voiceURI} value={v.voiceURI}>
                          {v.name} ({v.lang})
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              {abaConfig === 'mapas' && (
                <>
                  {/* Perspetiva e Cor da Rota */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-extrabold text-slate-300 mb-1">
                        Perspetiva do Mapa
                      </label>
                      <select
                        value={perspetivaMapa}
                        onChange={(e) =>
                          setPerspetivaMapa(e.target.value as PerspetivaMapaTipo)
                        }
                        className="w-full bg-[#101624] border border-white/15 rounded-xl px-3 py-2 text-white"
                      >
                        <option value="3d_simples">3D Dinâmico</option>
                        <option value="bird_view">Bird View (Edifícios 3D)</option>
                        <option value="2d">2D Clássico</option>
                        <option value="carta_militar">Carta Topográfica / Militar</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-extrabold text-slate-300 mb-1">
                        Cor da Rota Ativa
                      </label>
                      <select
                        value={corRotaFluorescente}
                        onChange={(e) => setCorRotaFluorescente(e.target.value)}
                        className="w-full bg-[#101624] border border-white/15 rounded-xl px-3 py-2 text-white"
                      >
                        <option value="auto">Automática (Ciano / Magenta)</option>
                        <option value="#00f0ff">Ciano Fluorescente</option>
                        <option value="#a3e635">Verde Lima Neon</option>
                        <option value="#facc15">Amarelo Alta Visibilidade</option>
                        <option value="#ff2e93">Magenta Motorsport</option>
                      </select>
                    </div>
                  </div>

                  {/* Carregar Ficheiro .pmtiles Local */}
                  <div className="bg-[#101624] border border-white/10 rounded-xl p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-white">
                        Mapas Vetoriais Offline (.PMTiles)
                      </span>
                      <label className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black px-3 py-1.5 rounded-xl cursor-pointer">
                        + Importar .pmtiles
                        <input
                          type="file"
                          accept=".pmtiles"
                          onChange={handleImportarPMTilesLocal}
                          className="hidden"
                        />
                      </label>
                    </div>

                    {estadoDownloadMapa.texto && (
                      <div className="text-amber-300 font-bold">
                        {estadoDownloadMapa.texto}
                      </div>
                    )}

                    {regioesOffline.length > 0 ? (
                      <div className="space-y-1.5 pt-1">
                        {regioesOffline.map((reg) => (
                          <div
                            key={reg.id}
                            className="flex items-center justify-between bg-[#090d16] border border-white/10 rounded-lg px-2.5 py-2"
                          >
                            <div>
                              <div className="font-extrabold text-emerald-300">
                                ✅ {reg.nomeRegiao}
                              </div>
                              <div className="text-[10px] text-slate-400">
                                {reg.nomeFicheiro} • {formatarTamanhoMB(reg.tamanhoBytes)}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={async () => {
                                const rest = await removerRegiaoPMTiles(reg.id);
                                setRegioesOffline(rest);
                                setOfflineMapVersion((v) => v + 1);
                              }}
                              className="text-slate-400 hover:text-rose-400 p-1"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-slate-400">
                        Nenhuma região offline instalada. A usar tiles vetoriais online.
                      </div>
                    )}
                  </div>

                  {/* Catálogo Ibéria por URL Direto */}
                  <div className="space-y-2">
                    <div className="font-extrabold text-slate-300">
                      Descarregar Região Ibéria por Link HTTPS (.pmtiles)
                    </div>
                    {REGIOES_IBERIA_PRESETS.map((preset) => (
                      <div
                        key={preset.id}
                        className="bg-[#101624] border border-white/10 rounded-xl p-2.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-extrabold text-white">{preset.nome}</span>
                          <span className="text-[10px] text-slate-400">
                            {preset.tamanhoEstimado}
                          </span>
                        </div>
                        <div className="flex gap-1.5">
                          <input
                            type="url"
                            value={urlsCatalogo[preset.id] || ''}
                            onChange={(e) => {
                              const next = { ...urlsCatalogo, [preset.id]: e.target.value };
                              setUrlsCatalogo(next);
                              guardarUrlsCatalogoRegioes(next);
                            }}
                            placeholder="https://.../regiao.pmtiles"
                            className="flex-1 bg-[#090d16] border border-white/15 rounded-lg px-2.5 py-1.5 text-white"
                          />
                          <button
                            type="button"
                            onClick={() => handleDescarregarRegiaoUrl(preset.id, preset.nome)}
                            className="bg-sky-500 hover:bg-sky-400 text-slate-950 font-black px-3 py-1.5 rounded-lg"
                          >
                            Baixar
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {abaConfig === 'drive' && (
                <div className="space-y-3">
                  <div className="bg-[#101624] border border-white/10 rounded-xl p-3 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-white flex items-center gap-1.5">
                        <Cloud className="w-4 h-4 text-sky-400" />
                        <span>Sincronização Google Drive (Solo & Replay)</span>
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-black ${
                          driveConfig.isConnected
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {driveConfig.isConnected ? 'Ligado' : 'Desligado'}
                      </span>
                    </div>

                    <input
                      type="text"
                      value={driveClientIdInput}
                      onChange={(e) => setDriveClientIdInput(e.target.value)}
                      placeholder="Google OAuth Client ID (.apps.googleusercontent.com)"
                      className="w-full bg-[#090d16] border border-white/15 rounded-xl px-3 py-2 text-white"
                    />

                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={driveFolderInput}
                        onChange={(e) => setDriveFolderInput(e.target.value)}
                        placeholder="Pasta Drive (ex: MotoAtlas_Logs)"
                        className="bg-[#090d16] border border-white/15 rounded-xl px-3 py-2 text-white"
                      />
                      <label className="flex items-center gap-2 bg-[#090d16] border border-white/15 rounded-xl px-3 py-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={driveAutoSyncInput}
                          onChange={(e) => setDriveAutoSyncInput(e.target.checked)}
                        />
                        <span className="font-bold text-slate-200">Auto-Sync ao terminar</span>
                      </label>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={handleLigarGoogleDrive}
                        className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black px-3 py-2 rounded-xl"
                      >
                        Ligar Conta Google Drive
                      </button>
                      <button
                        type="button"
                        onClick={handleSincronizarAgoraDrive}
                        className="bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 border border-sky-400/40 font-extrabold px-3 py-2 rounded-xl"
                      >
                        Sincronizar Pendentes ({driveConfig.pendingCount})
                      </button>
                      {driveConfig.isConnected && (
                        <button
                          type="button"
                          onClick={() => {
                            desligarContaGoogleDriveSolo();
                            setDriveConfig(obterConfiguracaoDriveSolo());
                          }}
                          className="bg-rose-500/20 text-rose-300 px-3 py-2 rounded-xl font-bold"
                        >
                          Desligar
                        </button>
                      )}
                    </div>

                    {driveStatusMsg && (
                      <div className="text-amber-300 font-bold">{driveStatusMsg}</div>
                    )}
                  </div>

                  {/* Importar GPX diretamente do Google Drive */}
                  <div className="bg-[#101624] border border-white/10 rounded-xl p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-white">
                        Rotas GPX no teu Google Drive
                      </span>
                      <button
                        type="button"
                        onClick={handleListarGpxDrive}
                        className="bg-white/10 hover:bg-white/15 px-2.5 py-1 rounded-lg font-bold"
                      >
                        {carregandoDriveFiles ? 'A carregar...' : 'Listar GPX'}
                      </button>
                    </div>
                    {ficheirosGpxDrive.map((f) => (
                      <div
                        key={f.id}
                        className="flex items-center justify-between bg-[#090d16] border border-white/10 rounded-lg px-2.5 py-2"
                      >
                        <span className="truncate font-bold text-slate-200">{f.name}</span>
                        <button
                          type="button"
                          onClick={() => handleCarregarGpxDoDrive(f)}
                          className="bg-amber-500 text-slate-950 font-black px-2.5 py-1 rounded-lg ml-2 shrink-0"
                        >
                          Abrir Rota
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {abaConfig === 'garagem' && (
                <div className="space-y-4">
                  {/* Marca da Mota (Splash & Cockpit) */}
                  <div>
                    <label className="block font-extrabold text-slate-300 mb-2">
                      Emblema & Identidade da Mota
                    </label>
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                      {MARCAS_MOTA.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setMarcaMotaId(m.id)}
                          className={`p-2 rounded-xl border text-center font-extrabold transition-all ${
                            marcaMotaId === m.id
                              ? 'bg-sky-500/20 border-sky-400 text-white'
                              : 'bg-[#101624] border-white/10 text-slate-400 hover:text-white'
                          }`}
                        >
                          {m.nome}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Autonomia do Depósito */}
                  <div className="bg-[#101624] border border-white/10 rounded-xl p-3 space-y-2">
                    <div className="font-extrabold text-white">
                      Gestão de Autonomia de Combustível
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-[11px] text-slate-400">
                          Autonomia Depósito Cheio (km)
                        </label>
                        <input
                          type="number"
                          value={autonomiaMaxKm}
                          onChange={(e) => setAutonomiaMaxKm(Number(e.target.value) || 300)}
                          className="w-full mt-1 bg-[#090d16] border border-white/15 rounded-lg px-2.5 py-1.5 text-white font-bold"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-400">
                          Autonomia Atual Estimada (km)
                        </label>
                        <input
                          type="number"
                          value={Math.round(autonomiaRestanteKm)}
                          onChange={(e) => setAutonomiaRestanteKm(Number(e.target.value) || 0)}
                          className="w-full mt-1 bg-[#090d16] border border-white/15 rounded-lg px-2.5 py-1.5 text-white font-bold"
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAutonomiaRestanteKm(autonomiaMaxKm)}
                      className="bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-400/40 font-extrabold px-3 py-1.5 rounded-lg"
                    >
                      ⛽ Atestar Depósito ({autonomiaMaxKm} km)
                    </button>
                  </div>

                  {/* Sensor de Inclinação (Lean Angle) */}
                  <div className="bg-[#101624] border border-white/10 rounded-xl p-3 flex items-center justify-between">
                    <div>
                      <div className="font-extrabold text-white">
                        Sensor de Inclinação em Curva (Lean Angle)
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Usa o giroscópio do iPhone montado no guiador
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {leanSensorAtivo && (
                        <button
                          type="button"
                          onClick={() => leanSensor.calibrarZero()}
                          className="bg-sky-500/20 text-sky-300 border border-sky-400/40 px-2.5 py-1.5 rounded-lg font-extrabold"
                        >
                          Calibrar 0°
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setLeanSensorAtivo((v) => !v)}
                        className={`px-3 py-1.5 rounded-lg font-black ${
                          leanSensorAtivo
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-white/10 text-slate-300'
                        }`}
                      >
                        {leanSensorAtivo ? 'Ativo' : 'Ativar'}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {abaConfig === 'habitos' && (
                <div className="space-y-3">
                  <div className="bg-[#101624] border border-white/10 rounded-xl p-3 flex items-center justify-between">
                    <div>
                      <div className="font-black text-white">
                        Aprendizagem Local de Condução (Local-First)
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        {perfilHabitos.totalViagensAnalisadas} viagens •{' '}
                        {perfilHabitos.totalKmAnalisados} km • Média{' '}
                        {perfilHabitos.velocidadeCruzeiroGlobalKmh} km/h
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPerfilHabitos(limparPerfilHabitos())}
                      className="bg-rose-500/20 text-rose-300 px-2.5 py-1.5 rounded-lg font-bold"
                    >
                      Limpar Histórico
                    </button>
                  </div>

                  {perfilHabitos.corredores.map((c) => (
                    <div
                      key={c.id}
                      className="bg-[#101624] border border-white/10 rounded-xl p-2.5"
                    >
                      <div className="font-extrabold text-amber-300">{c.destinoChave}</div>
                      <div className="text-[11px] text-slate-300 tabular-nums">
                        {c.totalViagens}x • Tempo médio real: {c.tempoMedioRealMin} min (
                        {c.velocidadeMediaRealKmh} km/h)
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
export default App;
