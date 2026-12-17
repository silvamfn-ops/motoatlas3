import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Navigation,
  MapPin,
  Search,
  Settings,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  ShieldAlert,
  AlertTriangle,
  Compass,
  FolderOpen,
  Cloud,
  Upload,
  CheckCircle2,
  RefreshCw,
  Fuel,
  Coffee,
  Eye,
  EyeOff,
  Gauge,
  Route,
  Zap,
  Sparkles,
  Plus,
  Trash2,
  X,
  ChevronRight,
  Radio,
  HardDrive,
  Activity,
  Bike,
} from 'lucide-react';

// Componentes
import NavigationMap, {
  ModoCameraMapa,
  POINaRota,
  RadaresProximosHUD,
} from './components/NavigationMap';
import LaneGuidanceBar from './components/LaneGuidanceBar';
import ManeuverIcon from './components/ManeuverIcon';
import SplashScreen from './components/SplashScreen';

// Dados
import { MARCAS_MOTA } from './data/marcasMota';
import {
  PONTOS_NEGROS_ANSR,
  PontoNegroANSR,
  analisarProximidadeRota,
  calcularBearingGraus,
  calcularDistanciaMetros,
} from './data/pontosNegrosPT';
import {
  RADARES_SINCRO_PT,
  RadarSINCRO,
  procurarRadaresOSMNaRota,
} from './data/radaresPT';

// Serviços
import {
  calcularRotasReais,
  geocodificarLocal,
  RotaCompleta,
  TipoRotaPreferida,
  PassoManobra,
} from './services/routingService';
import {
  avaliarRotasComIA,
  DecisaoRotaIA,
  RotaCandidata,
} from './services/aiRouteService';
import {
  analisarCondicoesConducao,
  AnaliseCondicoesConducao,
} from './services/rideConditionsService_2';
import {
  anunciarInstrucaoIntercom,
  anunciarAlertaSeguranca,
  configurarVozIntercom,
} from './services/intercomAudioService';
import {
  iniciarLeituraSensoresMoto,
  DadosSensorMoto,
} from './services/leanSensorService';
import {
  obterInfoViaAtualOSM,
  procurarRadaresEmRaioOSM,
  grausParaPontoCardeal,
  InfoViaAtual,
} from './services/freeRideRoadService';
import {
  procurarPOIsNaRota,
  CategoriaPOI,
} from './services/poiRouteService';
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
import {
  iniciarSessaoBlackbox,
  gravarPontoBlackbox,
  encerrarSessaoBlackbox,
  sincronizarCaixaNegraComDrive,
  recuperarSessoesInterrompidas,
  SessaoCaixaNegra,
} from './services/blackboxStorageService';
import { PontoTelemetria } from './services/telemetryService';
import {
  carregarConfigAutoSync,
  guardarConfigAutoSync,
  ConfigAutoSyncSolo,
} from './services/soloDriveAutoSync';
import {
  registarViagemConcluida,
  gerarContextoHabitosParaIA,
  obterResumoHabitos,
  PerfilHabitosCondutor,
} from './services/habitLearningService';
import {
  obterEstadoMapaOffline,
  carregarFicheiroPMTilesLocal,
  removerMapaOffline,
  EstadoMapaOffline,
} from './services/offlineVectorMapService';
import {
  IncidentesTransitoLocal,
  obterIncidentesTransitoNaRota,
  verificarTransitoNaRota,
} from './services/trafficService';

type PerfilCondutor = 'urban' | 'standard' | 'touring';
type ModoApp = 'planeamento' | 'navegacao' | 'estrada_livre';
type AbaDrawer = 'gpx' | 'offline' | 'definicoes' | 'habitos';

interface FavoritoLocal {
  id: string;
  nome: string;
  lat: number;
  lng: number;
}

const STORAGE_KEYS = {
  PERFIL: 'motoatlas_solo_perfil_v1',
  MARCA: 'motoatlas_solo_marca_v1',
  GEMINI_KEY: 'motoatlas_solo_gemini_key_v1',
  TOMTOM_KEY: 'motoatlas_solo_tomtom_key_v1',
  VOZ_ATIVA: 'motoatlas_solo_voz_v1',
  TIPO_ROTA: 'motoatlas_solo_tipo_rota_v1',
  FAVORITOS: 'motoatlas_solo_favoritos_v1',
  TRILHOS_GPX: 'motoatlas_solo_trilhos_gpx_v1',
  RADARES_PESSOAIS: 'motoatlas_solo_radares_pessoais_v1',
  ULTIMO_DESTINO: 'motoatlas_solo_ultimo_destino_v1',
};

const FAVORITOS_INICIAIS: FavoritoLocal[] = [
  { id: 'fav-rinchoa', nome: 'Casa (Rinchoa)', lat: 38.7782, lng: -9.3315 },
  { id: 'fav-lisboa', nome: 'Lisboa Centro', lat: 38.7223, lng: -9.1393 },
  { id: 'fav-milfontes', nome: 'Vila Nova de Milfontes', lat: 37.7248, lng: -8.7819 },
];

export function App() {
  // Splash Screen
  const [mostrarSplash, setMostrarSplash] = useState(true);

  // Configurações persistidas
  const [perfilCondutor, setPerfilCondutor] = useState<PerfilCondutor>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.PERFIL);
    return (saved as PerfilCondutor) || 'urban';
  });
  const [marcaId, setMarcaId] = useState<string>(
    () => localStorage.getItem(STORAGE_KEYS.MARCA) || 'motoatlas'
  );
  const [geminiApiKey, setGeminiApiKey] = useState<string>(
    () => localStorage.getItem(STORAGE_KEYS.GEMINI_KEY) || ''
  );
  const [tomtomApiKey, setTomtomApiKey] = useState<string>(
    () => localStorage.getItem(STORAGE_KEYS.TOMTOM_KEY) || ''
  );
  const [vozAtiva, setVozAtiva] = useState<boolean>(
    () => localStorage.getItem(STORAGE_KEYS.VOZ_ATIVA) !== 'false'
  );
  const [tipoRotaPreferida, setTipoRotaPreferida] = useState<TipoRotaPreferida>(
    () => (localStorage.getItem(STORAGE_KEYS.TIPO_ROTA) as TipoRotaPreferida) || 'rapida'
  );

  // Auto-Sync & Google Drive
  const [configDrive, setConfigDrive] = useState<ConfigAutoSyncSolo>(() => carregarConfigAutoSync());
  const [driveToken, setDriveToken] = useState<string | null>(null);
  const [driveArquivosGpx, setDriveArquivosGpx] = useState<DriveGpxFileItem[]>([]);
  const [aSincronizarDrive, setASincronizarDrive] = useState(false);
  const [statusSyncMsg, setStatusSyncMsg] = useState<string | null>(null);

  // Mapas Offline (.pmtiles)
  const [estadoOffline, setEstadoOffline] = useState<EstadoMapaOffline>(() =>
    obterEstadoMapaOffline()
  );

  // Hábitos aprendidos
  const [perfilHabitos, setPerfilHabitos] = useState<PerfilHabitosCondutor>(() =>
    obterResumoHabitos()
  );

  // Modo & UI
  const [modoApp, setModoApp] = useState<ModoApp>('planeamento');
  const [modoFullScreen, setModoFullScreen] = useState(false);
  const [modoCamera, setModoCamera] = useState<ModoCameraMapa>('3d_cockpit');
  const [drawerAberto, setDrawerAberto] = useState<AbaDrawer | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // GPS & Telemetria em Tempo Real
  const [posicaoAtual, setPosicaoAtual] = useState<[number, number]>([38.7782, -9.3315]);
  const [gpsFixado, setGpsFixado] = useState(false);
  const [velocidadeKmh, setVelocidadeKmh] = useState(0);
  const [headingGraus, setHeadingGraus] = useState(0);
  const [altitudeMetros, setAltitudeMetros] = useState<number | undefined>(undefined);
  const [precisaoGps, setPrecisaoGps] = useState<number>(15);
  const [dadosSensor, setDadosSensor] = useState<DadosSensorMoto>({
    anguloInclinacao: 0,
    inclinacaoMaxima: 0,
    forcaG: 1.0,
    sensorAtivo: false,
  });

  // Pesquisa & Destino
  const [queryDestino, setQueryDestino] = useState('');
  const [destinoSelecionado, setDestinoSelecionado] = useState<{
    lat: number;
    lng: number;
    nome: string;
  } | null>(null);
  const [aCalcularRota, setACalcularRota] = useState(false);
  const [favoritos, setFavoritos] = useState<FavoritoLocal[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.FAVORITOS);
      return raw ? JSON.parse(raw) : FAVORITOS_INICIAIS;
    } catch {
      return FAVORITOS_INICIAIS;
    }
  });

  // Rotas, IA & Condições
  const [rotasDisponiveis, setRotasDisponiveis] = useState<RotaCompleta[]>([]);
  const [rotaAtivaId, setRotaAtivaId] = useState<string>('');
  const [decisaoIA, setDecisaoIA] = useState<DecisaoRotaIA | null>(null);
  const [condicoesConducao, setCondicoesConducao] = useState<AnaliseCondicoesConducao | null>(null);

  // Navegação Ativa
  const [indicePassoAtual, setIndicePassoAtual] = useState(0);
  const [distanciaProximoPasso, setDistanciaProximoPasso] = useState(0);
  const [distanciaRestanteKm, setDistanciaRestanteKm] = useState(0);
  const [tempoRestanteMin, setTempoRestanteMin] = useState(0);
  const [foraDeRotaContagem, setForaDeRotaContagem] = useState(0);
  const [aRecalcularRota, setARecalcularRota] = useState(false);

  // POIs na Rota
  const [poisRota, setPoisRota] = useState<POINaRota[]>([]);
  const [categoriaPoiAtiva, setCategoriaPoiAtiva] = useState<CategoriaPOI | null>(null);
  const [aProcurarPois, setAProcurarPois] = useState(false);

  // Radares, Pontos Negros & Trânsito
  const [radaresDinamicosOSM, setRadaresDinamicosOSM] = useState<RadarSINCRO[]>([]);
  const [radaresPessoais, setRadaresPessoais] = useState<RadarSINCRO[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.RADARES_PESSOAIS);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [incidentesTransito, setIncidentesTransito] = useState<IncidentesTransitoLocal[]>([]);
  const [radarProximoHUD, setRadarProximoHUD] = useState<RadaresProximosHUD | null>(null);
  const [pontoNegroProximo, setPontoNegroProximo] = useState<{
    ponto: PontoNegroANSR;
    distanciaMetros: number;
  } | null>(null);

  // Modo Estrada Livre (Free Ride)
  const [infoViaLivre, setInfoViaLivre] = useState<InfoViaAtual | null>(null);

  // Trilhos GPX/KML/KMZ salvos
  const [trilhosGpxSalvos, setTrilhosGpxSalvos] = useState<RotaGPXSalva[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.TRILHOS_GPX);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  // Caixa Negra (Blackbox)
  const sessaoBlackboxRef = useRef<SessaoCaixaNegra | null>(null);
  const inicioViagemMsRef = useRef<number>(0);
  const velMaxViagemRef = useRef<number>(0);
  const somaVelViagemRef = useRef<number>(0);
  const amostrasVelRef = useRef<number>(0);

  // Refs para evitar repetição de voz e throttling
  const ultimaPosRef = useRef<[number, number] | null>(null);
  const ultimoPassoAnunciadoRef = useRef<string>('');
  const ultimoRadarAnunciadoRef = useRef<string>('');
  const ultimoPontoNegroAnunciadoRef = useRef<string>('');
  const ultimaConsultaOSMRef = useRef<number>(0);
  const wakeLockRef = useRef<any>(null);

  const marcaAtual = useMemo(
    () => MARCAS_MOTA.find((m) => m.id === marcaId) || MARCAS_MOTA[0],
    [marcaId]
  );

  const rotaAtiva = useMemo(
    () => rotasDisponiveis.find((r) => r.id === rotaAtivaId) || rotasDisponiveis[0] || null,
    [rotasDisponiveis, rotaAtivaId]
  );

  const todosRadares = useMemo(() => {
    const mapa = new Map<string, RadarSINCRO>();
    RADARES_SINCRO_PT.forEach((r) => mapa.set(r.id, r));
    radaresDinamicosOSM.forEach((r) => mapa.set(r.id, r));
    radaresPessoais.forEach((r) => mapa.set(r.id, r));
    return Array.from(mapa.values());
  }, [radaresDinamicosOSM, radaresPessoais]);

  const mostrarToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3600);
  }, []);

  // Persistência de preferências
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.PERFIL, perfilCondutor);
  }, [perfilCondutor]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.MARCA, marcaId);
  }, [marcaId]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.GEMINI_KEY, geminiApiKey);
  }, [geminiApiKey]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.TOMTOM_KEY, tomtomApiKey);
  }, [tomtomApiKey]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.VOZ_ATIVA, String(vozAtiva));
    configurarVozIntercom({ ativa: vozAtiva });
  }, [vozAtiva]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.TIPO_ROTA, tipoRotaPreferida);
  }, [tipoRotaPreferida]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.FAVORITOS, JSON.stringify(favoritos));
  }, [favoritos]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.TRILHOS_GPX, JSON.stringify(trilhosGpxSalvos));
  }, [trilhosGpxSalvos]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.RADARES_PESSOAIS, JSON.stringify(radaresPessoais));
  }, [radaresPessoais]);

  // Recuperar sessões da caixa negra interrompidas no arranque
  useEffect(() => {
    recuperarSessoesInterrompidas().catch(() => {});
  }, []);

  // Wake Lock para manter ecrã ligado na mota (quando suportado)
  useEffect(() => {
    const ativarWakeLock = async () => {
      try {
        if ('wakeLock' in navigator && modoApp !== 'planeamento') {
          wakeLockRef.current = await (navigator as any).wakeLock.request('screen');
        }
      } catch {
        // Ignorado em iOS 15 se não suportado
      }
    };
    ativarWakeLock();
    return () => {
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    };
  }, [modoApp]);

  // Sensores de inclinação e Força G
  useEffect(() => {
    if (modoApp === 'planeamento') return;
    const pararSensores = iniciarLeituraSensoresMoto((dados) => {
      setDadosSensor(dados);
    });
    return () => pararSensores();
  }, [modoApp]);

  // Rastreio GPS contínuo (watchPosition)
  useEffect(() => {
    if (!('geolocation' in navigator)) {
      mostrarToast('GPS indisponível neste dispositivo.');
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const novaPos: [number, number] = [lat, lng];

        setPosicaoAtual(novaPos);
        setGpsFixado(true);
        setPrecisaoGps(Math.round(pos.coords.accuracy || 10));
        if (pos.coords.altitude !== null && pos.coords.altitude !== undefined) {
          setAltitudeMetros(Math.round(pos.coords.altitude));
        }

        // Velocidade (m/s -> km/h)
        let vel = 0;
        if (pos.coords.speed !== null && pos.coords.speed >= 0) {
          vel = Math.round(pos.coords.speed * 3.6);
        } else if (ultimaPosRef.current) {
          const d = calcularDistanciaMetros(
            ultimaPosRef.current[0],
            ultimaPosRef.current[1],
            lat,
            lng
          );
          if (d > 2 && d < 150) vel = Math.round(d * 3.6);
        }
        setVelocidadeKmh(vel);

        // Rumo (Heading)
        if (
          pos.coords.heading !== null &&
          !Number.isNaN(pos.coords.heading) &&
          vel > 4
        ) {
          setHeadingGraus(Math.round(pos.coords.heading));
        } else if (ultimaPosRef.current && vel > 4) {
          const d = calcularDistanciaMetros(
            ultimaPosRef.current[0],
            ultimaPosRef.current[1],
            lat,
            lng
          );
          if (d > 5) {
            setHeadingGraus(
              calcularBearingGraus(
                ultimaPosRef.current[0],
                ultimaPosRef.current[1],
                lat,
                lng
              )
            );
          }
        }

        ultimaPosRef.current = novaPos;

        // Gravar ponto na Caixa Negra se houver sessão ativa
        if (sessaoBlackboxRef.current) {
          if (vel > velMaxViagemRef.current) velMaxViagemRef.current = vel;
          if (vel > 3) {
            somaVelViagemRef.current += vel;
            amostrasVelRef.current += 1;
          }
          const pt: PontoTelemetria = {
            lat,
            lng,
            velocidadeKmh: vel,
            altitudeMetros: pos.coords.altitude ?? undefined,
            anguloInclinacao: dadosSensor.anguloInclinacao,
            forcaG: dadosSensor.forcaG,
            timestampISO: new Date().toISOString(),
          };
          gravarPontoBlackbox(sessaoBlackboxRef.current.sessionId, pt).catch(() => {});
        }
      },
      (err) => {
        if (err.code === 1) {
          mostrarToast('Permissão de localização negada nas definições.');
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 1500,
        timeout: 10000,
      }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [dadosSensor.anguloInclinacao, dadosSensor.forcaG, mostrarToast]);

  // Monitorização de Radares SINCRO/OSM/Pessoais e Pontos Negros ANSR em movimento
  useEffect(() => {
    if (modoApp === 'planeamento') {
      setRadarProximoHUD(null);
      setPontoNegroProximo(null);
      return;
    }

    const [lat, lng] = posicaoAtual;

    // 1. Verificar Radar mais próximo (< 650m)
    let melhorRadar: { radar: RadarSINCRO; dist: number } | null = null;
    for (const r of todosRadares) {
      const d = calcularDistanciaMetros(lat, lng, r.lat, r.lng);
      const raio = r.raioAlertaMetros || 550;
      if (d <= raio && (!melhorRadar || d < melhorRadar.dist)) {
        melhorRadar = { radar: r, dist: d };
      }
    }

    if (melhorRadar) {
      setRadarProximoHUD({
        radar: melhorRadar.radar,
        distanciaMetros: melhorRadar.dist,
      });
      if (ultimoRadarAnunciadoRef.current !== melhorRadar.radar.id) {
        ultimoRadarAnunciadoRef.current = melhorRadar.radar.id;
        anunciarAlertaSeguranca(
          `Atenção, radar a ${melhorRadar.dist} metros. Limite ${melhorRadar.radar.limiteKmh} quilómetros por hora.`
        );
      }
    } else {
      setRadarProximoHUD(null);
    }

    // 2. Verificar Ponto Negro ANSR mais próximo
    let melhorPN: { ponto: PontoNegroANSR; dist: number } | null = null;
    for (const pn of PONTOS_NEGROS_ANSR) {
      const d = calcularDistanciaMetros(lat, lng, pn.lat, pn.lng);
      if (d <= pn.raioAlertaMetros && (!melhorPN || d < melhorPN.dist)) {
        melhorPN = { ponto: pn, dist: d };
      }
    }

    if (melhorPN) {
      setPontoNegroProximo({
        ponto: melhorPN.ponto,
        distanciaMetros: melhorPN.dist,
      });
      if (ultimoPontoNegroAnunciadoRef.current !== melhorPN.ponto.id) {
        ultimoPontoNegroAnunciadoRef.current = melhorPN.ponto.id;
        anunciarAlertaSeguranca(
          `Zona de acumulação de acidentes na ${melhorPN.ponto.via}. ${melhorPN.ponto.riscoMotociclistas}.`
        );
      }
    } else {
      setPontoNegroProximo(null);
    }
  }, [posicaoAtual, todosRadares, modoApp]);

  // Atualização de via e radares OSM no Modo Estrada Livre (Free Ride)
  useEffect(() => {
    if (modoApp !== 'estrada_livre') return;

    const agora = Date.now();
    if (agora - ultimaConsultaOSMRef.current < 15000) return;
    ultimaConsultaOSMRef.current = agora;

    const [lat, lng] = posicaoAtual;
    obterInfoViaAtualOSM(lat, lng)
      .then((info) => {
        if (info) setInfoViaLivre(info);
      })
      .catch(() => {});

    procurarRadaresEmRaioOSM(lat, lng, 12000)
      .then((rads) => {
        if (rads.length > 0) {
          setRadaresDinamicosOSM((prev) => {
            const map = new Map(prev.map((p) => [p.id, p]));
            rads.forEach((r) => map.set(r.id, r));
            return Array.from(map.values());
          });
        }
      })
      .catch(() => {});
  }, [modoApp, posicaoAtual]);

  // Cálculo de Rota + Avaliação IA + Condições de Condução
  const calcularEAnalisarRotas = useCallback(
    async (
      destLat: number,
      destLng: number,
      destNome: string,
      isRecalculo = false
    ) => {
      if (isRecalculo) {
        setARecalcularRota(true);
      } else {
        setACalcularRota(true);
        setDecisaoIA(null);
        setCondicoesConducao(null);
        setPoisRota([]);
        setCategoriaPoiAtiva(null);
      }

      try {
        const rotas = await calcularRotasReais(
          posicaoAtual[0],
          posicaoAtual[1],
          destLat,
          destLng,
          perfilCondutor,
          tomtomApiKey || undefined
        );

        if (!rotas || rotas.length === 0) {
          mostrarToast('Não foi possível calcular rota para este destino.');
          return;
        }

        setRotasDisponiveis(rotas);

        // Escolher rota inicial conforme preferência
        let escolhidaInicial =
          rotas.find((r) => r.tipoVia === tipoRotaPreferida) || rotas[0];

        // Se for recálculo em navegação ativa, mantém o mesmo tipo de via
        if (isRecalculo) {
          setRotaAtivaId(escolhidaInicial.id);
          setIndicePassoAtual(0);
          ultimoPassoAnunciadoRef.current = '';
          anunciarInstrucaoIntercom('Rota recalculada.', undefined, 0);
        } else {
          setRotaAtivaId(escolhidaInicial.id);

          // Procurar radares OSM na bounding box da rota principal
          procurarRadaresOSMNaRota(escolhidaInicial.coordenadas)
            .then((radsOsm) => {
              if (radsOsm.length > 0) {
                setRadaresDinamicosOSM((prev) => {
                  const map = new Map(prev.map((p) => [p.id, p]));
                  radsOsm.forEach((r) => map.set(r.id, r));
                  return Array.from(map.values());
                });
              }
            })
            .catch(() => {});

          // Incidentes de trânsito TomTom
          if (tomtomApiKey) {
            obterIncidentesTransitoNaRota(escolhidaInicial.coordenadas, tomtomApiKey)
              .then((inc) => setIncidentesTransito(inc))
              .catch(() => {});
          }

          // Avaliação IA (Gemini ou fallback local)
          const candidatas: RotaCandidata[] = rotas.map((r) => ({
            id: r.id,
            resumo: r.resumo,
            distanciaKm: r.distanciaKm,
            tempoEstimadoMin: r.tempoEstimadoMin,
            atrasoTransitoMin: r.atrasoTransitoMin,
            temPortagens: r.temPortagens,
            indiceSinuosidade: r.indiceSinuosidade,
            incidentes: r.incidentes,
            pontosNegrosCount: r.pontosNegrosCount,
            pontosNegrosVias: r.pontosNegrosVias,
            pontosAmostragem: r.pontosAmostragem,
          }));

          const contextoHabitos = gerarContextoHabitosParaIA();
          const decisao = await avaliarRotasComIA(geminiApiKey, candidatas, {
            veiculo: 'mota',
            perfilCondutor,
            contextoHabitosPrompt: contextoHabitos,
            viasPreferidasHabito: perfilHabitos.viasFrequentes.map((v) => v.via),
          });

          setDecisaoIA(decisao);
          const rotaRecomendadaIA = rotas.find((r) => r.id === decisao.rota_escolhida_id);
          if (rotaRecomendadaIA) {
            escolhidaInicial = rotaRecomendadaIA;
            setRotaAtivaId(rotaRecomendadaIA.id);
          }

          // Condições meteorológicas e vento na rota escolhida
          analisarCondicoesConducao(escolhidaInicial.coordenadas)
            .then((cond) => setCondicoesConducao(cond))
            .catch(() => {});
        }
      } catch (err: any) {
        mostrarToast(err?.message || 'Erro ao calcular rota.');
      } finally {
        setACalcularRota(false);
        setARecalcularRota(false);
      }
    },
    [
      posicaoAtual,
      perfilCondutor,
      tomtomApiKey,
      tipoRotaPreferida,
      geminiApiKey,
      perfilHabitos.viasFrequentes,
      mostrarToast,
    ]
  );

  // Pesquisar destino por texto
  const handlePesquisarDestino = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = queryDestino.trim();
    if (!q) return;

    setACalcularRota(true);
    try {
      const res = await geocodificarLocal(q, posicaoAtual[0], posicaoAtual[1]);
      if (!res) {
        mostrarToast(`Local "${q}" não encontrado.`);
        setACalcularRota(false);
        return;
      }
      const dest = { lat: res.lat, lng: res.lng, nome: res.nomeCurto };
      setDestinoSelecionado(dest);
      localStorage.setItem(STORAGE_KEYS.ULTIMO_DESTINO, JSON.stringify(dest));
      await calcularEAnalisarRotas(dest.lat, dest.lng, dest.nome, false);
    } catch {
      mostrarToast('Erro na pesquisa de morada.');
      setACalcularRota(false);
    }
  };

  const handleSelecionarFavorito = async (fav: FavoritoLocal) => {
    setQueryDestino(fav.nome);
    setDestinoSelecionado({ lat: fav.lat, lng: fav.lng, nome: fav.nome });
    await calcularEAnalisarRotas(fav.lat, fav.lng, fav.nome, false);
  };

  const handleAdicionarFavoritoAtual = () => {
    if (!destinoSelecionado) return;
    if (favoritos.some((f) => f.nome === destinoSelecionado.nome)) {
      mostrarToast('Este destino já está nos favoritos.');
      return;
    }
    const novo: FavoritoLocal = {
      id: `fav_${Date.now()}`,
      nome: destinoSelecionado.nome,
      lat: destinoSelecionado.lat,
      lng: destinoSelecionado.lng,
    };
    setFavoritos((prev) => [novo, ...prev]);
    mostrarToast(`Guardado nos favoritos: ${destinoSelecionado.nome}`);
  };

  // Lógica de Navegação Turn-by-Turn & Recálculo Automático
  useEffect(() => {
    if (modoApp !== 'navegacao' || !rotaAtiva) return;

    const [lat, lng] = posicaoAtual;
    const passos = rotaAtiva.passos;

    // 1. Verificar desvio da rota (> 85 metros) para recálculo automático
    if (
      destinoSelecionado &&
      !aRecalcularRota &&
      rotaAtiva.coordenadas.length > 2
    ) {
      const prox = analisarProximidadeRota(lat, lng, rotaAtiva.coordenadas);
      if (prox.distanciaMetros > 85) {
        setForaDeRotaContagem((c) => {
          const novo = c + 1;
          if (novo >= 3) {
            calcularEAnalisarRotas(
              destinoSelecionado.lat,
              destinoSelecionado.lng,
              destinoSelecionado.nome,
              true
            );
            return 0;
          }
          return novo;
        });
      } else if (foraDeRotaContagem > 0) {
        setForaDeRotaContagem(0);
      }
    }

    // 2. Avançar passo de manobra conforme aproximação GPS
    if (passos && passos.length > 0) {
      let idx = Math.min(indicePassoAtual, passos.length - 1);
      const passoAtual = passos[idx];
      const distPasso = calcularDistanciaMetros(
        lat,
        lng,
        passoAtual.coordenada[0],
        passoAtual.coordenada[1]
      );

      setDistanciaProximoPasso(distPasso);

      // Se chegou a menos de 32m da manobra atual, avança para a próxima
      if (distPasso < 32 && idx < passos.length - 1) {
        idx = idx + 1;
        setIndicePassoAtual(idx);
      }

      const passoParaAnunciar = passos[idx];
      const distAnuncio = calcularDistanciaMetros(
        lat,
        lng,
        passoParaAnunciar.coordenada[0],
        passoParaAnunciar.coordenada[1]
      );

      // Anúncio de voz conciso sem repetição redundante de autoestrada
      const chaveAnuncio = `${idx}_${distAnuncio <= 120 ? 'perto' : distAnuncio <= 450 ? 'medio' : 'longe'}`;
      if (
        (distAnuncio <= 450 || idx === 0) &&
        ultimoPassoAnunciadoRef.current !== chaveAnuncio
      ) {
        ultimoPassoAnunciadoRef.current = chaveAnuncio;
        anunciarInstrucaoIntercom(
          passoParaAnunciar.instrucao,
          passoParaAnunciar.rua,
          distAnuncio
        );
      }

      // Calcular distância e tempo restantes aproximados
      let distSoma = distAnuncio;
      for (let i = idx + 1; i < passos.length; i++) {
        distSoma += passos[i].distanciaMetros;
      }
      const kmRest = Math.max(0.1, Number((distSoma / 1000).toFixed(1)));
      setDistanciaRestanteKm(kmRest);

      const proporcao =
        rotaAtiva.distanciaKm > 0
          ? Math.min(1, kmRest / rotaAtiva.distanciaKm)
          : 0;
      setTempoRestanteMin(Math.max(1, Math.round(rotaAtiva.tempoEstimadoMin * proporcao)));
    }
  }, [
    modoApp,
    rotaAtiva,
    posicaoAtual,
    indicePassoAtual,
    destinoSelecionado,
    aRecalcularRota,
    foraDeRotaContagem,
    calcularEAnalisarRotas,
  ]);

  // Iniciar Navegação Guiada
  const iniciarNavegacaoGuiada = async () => {
    if (!rotaAtiva) return;
    setIndicePassoAtual(0);
    setForaDeRotaContagem(0);
    ultimoPassoAnunciadoRef.current = '';
    setModoApp('navegacao');
    setModoCamera('3d_cockpit');

    inicioViagemMsRef.current = Date.now();
    velMaxViagemRef.current = 0;
    somaVelViagemRef.current = 0;
    amostrasVelRef.current = 0;

    try {
      const sessao = await iniciarSessaoBlackbox(
        destinoSelecionado?.nome || rotaAtiva.resumo
      );
      sessaoBlackboxRef.current = sessao;
    } catch {
      // Continua navegação mesmo se IndexedDB falhar
    }

    const primeiroPasso = rotaAtiva.passos[0];
    if (primeiroPasso) {
      anunciarInstrucaoIntercom(
        primeiroPasso.instrucao,
        primeiroPasso.rua,
        primeiroPasso.distanciaMetros
      );
    }
  };

  // Iniciar Modo Estrada Livre (Free Ride)
  const iniciarEstradaLivre = async () => {
    setModoApp('estrada_livre');
    setModoCamera('3d_cockpit');
    inicioViagemMsRef.current = Date.now();
    velMaxViagemRef.current = 0;
    somaVelViagemRef.current = 0;
    amostrasVelRef.current = 0;

    try {
      const sessao = await iniciarSessaoBlackbox('Estrada Livre');
      sessaoBlackboxRef.current = sessao;
    } catch {
      // Ignora
    }

    anunciarAlertaSeguranca('Modo Estrada Livre ativo. Radares e pontos negros monitorizados.');
  };

  // Terminar Navegação / Estrada Livre e gravar hábitos + sincronizar Drive
  const terminarSessaoAtiva = async () => {
    const duracaoMin = Math.max(
      1,
      Math.round((Date.now() - inicioViagemMsRef.current) / 60000)
    );
    const velMedia =
      amostrasVelRef.current > 0
        ? Math.round(somaVelViagemRef.current / amostrasVelRef.current)
        : 0;

    // Registar aprendizagem de hábitos se houve rota
    if (rotaAtiva && destinoSelecionado) {
      const viasUsadas = Array.from(
        new Set(
          rotaAtiva.passos
            .map((p) => p.rua)
            .filter((r) => r && r.length >= 2 && r !== 'Via Local')
        )
      ).slice(0, 6);

      const novoPerfil = registarViagemConcluida({
        origemLabel: 'Partida GPS',
        destinoLabel: destinoSelecionado.nome,
        destinoLat: destinoSelecionado.lat,
        destinoLng: destinoSelecionado.lng,
        tipoRotaEscolhida: rotaAtiva.tipoVia,
        perfilCondutor,
        viasPrincipais: viasUsadas,
        distanciaKm: rotaAtiva.distanciaKm,
        duracaoMin,
        velocidadeMediaKmh: velMedia,
        velocidadeMaximaKmh: velMaxViagemRef.current,
      });
      setPerfilHabitos(novoPerfil);
    }

    // Encerrar sessão na Caixa Negra
    if (sessaoBlackboxRef.current) {
      const sid = sessaoBlackboxRef.current.sessionId;
      sessaoBlackboxRef.current = null;
      await encerrarSessaoBlackbox(sid).catch(() => {});

      if (configDrive.ativo && driveToken) {
        sincronizarCaixaNegraComDrive(driveToken, configDrive.nomePasta)
          .then((res) => {
            if (res.sincronizadas > 0) {
              mostrarToast(`${res.sincronizadas} registo(s) sincronizado(s) com o Drive.`);
            }
          })
          .catch(() => {});
      }
    }

    setModoApp('planeamento');
    setModoFullScreen(false);
    setPoisRota([]);
    setCategoriaPoiAtiva(null);
  };

  // Procurar POIs ao longo da rota (Bombas, Café, Miradouros)
  const handleTogglePOIsRota = async (cat: CategoriaPOI) => {
    if (!rotaAtiva) return;
    if (categoriaPoiAtiva === cat) {
      setCategoriaPoiAtiva(null);
      setPoisRota([]);
      return;
    }
    setCategoriaPoiAtiva(cat);
    setAProcurarPois(true);
    try {
      const encontrados = await procurarPOIsNaRota(rotaAtiva.coordenadas, cat);
      setPoisRota(
        encontrados.map((p) => ({
          id: p.id,
          nome: p.nome,
          categoria: p.categoria,
          lat: p.lat,
          lng: p.lng,
          distanciaRotaMetros: p.distanciaRotaMetros,
        }))
      );
      if (encontrados.length === 0) {
        mostrarToast('Nenhum ponto encontrado neste troço.');
      }
    } catch {
      mostrarToast('Erro ao pesquisar pontos na rota.');
    } finally {
      setAProcurarPois(false);
    }
  };

  // Adicionar Radar Pessoal no local atual
  const handleMarcarRadarPessoal = () => {
    const novo: RadarSINCRO = {
      id: `pessoal-${Date.now()}`,
      via: infoViaLivre?.nomeVia || rotaAtiva?.passos[indicePassoAtual]?.rua || 'Via Local',
      local: 'Marcado pelo Condutor',
      tipo: 'pessoal',
      limiteKmh:
        infoViaLivre?.limiteKmh ||
        rotaAtiva?.passos[indicePassoAtual]?.limiteViaKmh ||
        80,
      lat: posicaoAtual[0],
      lng: posicaoAtual[1],
      raioAlertaMetros: 550,
    };
    setRadaresPessoais((prev) => [novo, ...prev]);
    mostrarToast(`Radar pessoal guardado (${novo.limiteKmh} km/h).`);
    anunciarAlertaSeguranca('Radar pessoal registado neste ponto.');
  };

  // Importar ficheiro GPX / KML / KMZ local
  const handleImportarFicheiroTrilho = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const trilho = await importarFicheiroTrilho(file);
      if (!trilho) {
        mostrarToast('Não foi possível ler coordenadas válidas do ficheiro.');
        return;
      }
      setTrilhosGpxSalvos((prev) => [trilho, ...prev]);
      const rotaConvertida = converterGPXParaRotaCompleta(trilho, todosRadares);
      setRotasDisponiveis([rotaConvertida]);
      setRotaAtivaId(rotaConvertida.id);
      setDestinoSelecionado({
        lat: trilho.coordenadas[trilho.coordenadas.length - 1][0],
        lng: trilho.coordenadas[trilho.coordenadas.length - 1][1],
        nome: trilho.nome,
      });
      setDrawerAberto(null);
      mostrarToast(`Trilho "${trilho.nome}" (${trilho.distanciaKm} km) carregado.`);
    } catch {
      mostrarToast('Erro ao importar ficheiro GPX/KML/KMZ.');
    } finally {
      e.target.value = '';
    }
  };

  // Ligar ao Google Drive & Listar GPX
  const handleConectarGoogleDrive = async () => {
    if (!configDrive.clientId.trim()) {
      mostrarToast('Introduz o Google OAuth Client ID primeiro.');
      return;
    }
    setASincronizarDrive(true);
    try {
      const token = await autenticarGoogleDrive(configDrive.clientId, false);
      setDriveToken(token);
      const lista = await listarFicheirosGpxNoDrive(token, configDrive.nomePasta);
      setDriveArquivosGpx(lista);
      const syncRes = await sincronizarCaixaNegraComDrive(
        token,
        configDrive.nomePasta,
        sessaoBlackboxRef.current?.sessionId
      );
      setStatusSyncMsg(
        `Ligado • ${lista.length} GPX • ${syncRes.sincronizadas} log(s) enviados`
      );
      mostrarToast('Google Drive ligado com sucesso.');
    } catch (err: any) {
      mostrarToast(err?.message || 'Erro ao autenticar Google Drive.');
    } finally {
      setASincronizarDrive(false);
    }
  };

  const handleCarregarGpxDoDrive = async (item: DriveGpxFileItem) => {
    if (!driveToken) return;
    setASincronizarDrive(true);
    try {
      const xml = await descarregarConteudoGpxDrive(driveToken, item.id);
      const file = new File([xml], item.name, { type: 'application/gpx+xml' });
      const trilho = await importarFicheiroTrilho(file);
      if (!trilho) {
        mostrarToast('Ficheiro GPX inválido no Drive.');
        return;
      }
      const rotaConvertida = converterGPXParaRotaCompleta(trilho, todosRadares);
      setRotasDisponiveis([rotaConvertida]);
      setRotaAtivaId(rotaConvertida.id);
      setDestinoSelecionado({
        lat: trilho.coordenadas[trilho.coordenadas.length - 1][0],
        lng: trilho.coordenadas[trilho.coordenadas.length - 1][1],
        nome: trilho.nome,
      });
      setDrawerAberto(null);
      mostrarToast(`Trilho "${trilho.nome}" carregado do Google Drive.`);
    } catch (err: any) {
      mostrarToast(err?.message || 'Erro ao descarregar GPX do Drive.');
    } finally {
      setASincronizarDrive(false);
    }
  };

  // Carregar mapa offline .pmtiles
  const handleImportarPMTiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const estado = await carregarFicheiroPMTilesLocal(file);
      setEstadoOffline(estado);
      mostrarToast(`Mapa offline "${estado.nomeFicheiro}" ativado.`);
    } catch (err: any) {
      mostrarToast(err?.message || 'Erro ao carregar ficheiro .pmtiles.');
    } finally {
      e.target.value = '';
    }
  };

  const passoAtualNav: PassoManobra | null =
    rotaAtiva && rotaAtiva.passos.length > 0
      ? rotaAtiva.passos[Math.min(indicePassoAtual, rotaAtiva.passos.length - 1)]
      : null;

  const limiteVelocidadeAtual =
    modoApp === 'navegacao'
      ? passoAtualNav?.limiteViaKmh || 90
      : infoViaLivre?.limiteKmh || 90;

  const excessoVelocidade = velocidadeKmh > limiteVelocidadeAtual + 4;

  const formatarDistancia = (metros: number) => {
    if (metros >= 1000) return `${(metros / 1000).toFixed(1)} km`;
    return `${Math.round(metros / 10) * 10} m`;
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-slate-950 text-slate-100 select-none font-sans">
      {mostrarSplash && (
        <SplashScreen
          marca={marcaAtual}
          onConcluir={() => setMostrarSplash(false)}
        />
      )}

      {/* MAPA VETORIAL / RASTER DE FUNDO */}
      <div className="absolute inset-0 z-0">
        <NavigationMap
          posicaoAtual={posicaoAtual}
          headingGraus={headingGraus}
          velocidadeKmh={velocidadeKmh}
          rotaAtiva={rotaAtiva}
          rotasAlternativas={
            modoApp === 'planeamento'
              ? rotasDisponiveis.filter((r) => r.id !== rotaAtiva?.id)
              : []
          }
          onSelecionarRotaAlternativa={(id) => setRotaAtivaId(id)}
          modoNavegacao={modoApp !== 'planeamento'}
          modoCamera={modoCamera}
          onAlternarModoCamera={() =>
            setModoCamera((prev) =>
              prev === '3d_cockpit'
                ? '2d_norte'
                : prev === '2d_norte'
                ? 'visao_geral'
                : '3d_cockpit'
            )
          }
          radares={todosRadares}
          pontosNegros={PONTOS_NEGROS_ANSR}
          incidentesTransito={incidentesTransito}
          poisRota={poisRota}
          radarProximoHUD={radarProximoHUD}
          corPrimariaMarca={marcaAtual.corPrimaria}
        />
      </div>

      {/* TOAST DE NOTIFICAÇÃO RÁPIDA */}
      {toastMsg && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 bg-slate-900/95 border border-sky-400/50 text-white px-4 py-2.5 rounded-full shadow-2xl text-sm font-semibold flex items-center gap-2 backdrop-blur-md">
          <Sparkles className="w-4 h-4 text-sky-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 1. MODO PLANEAMENTO (ANTES DE ARRANCAR)                               */}
      {/* ===================================================================== */}
      {modoApp === 'planeamento' && (
        <>
          {/* BARRA SUPERIOR: MARCA, PERFIL CONDUTOR & FERRAMENTAS */}
          <div className="relative z-20 p-3 pt-4 flex flex-col gap-2.5 bg-gradient-to-b from-slate-950/95 via-slate-950/80 to-transparent">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 bg-slate-900/90 border border-slate-800 px-3 py-1.5 rounded-2xl shadow-lg">
                <img
                  src={marcaAtual.logoPath}
                  alt={marcaAtual.nome}
                  className="w-7 h-7 object-contain"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = 'none';
                  }}
                />
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-black text-sm tracking-wide text-white">
                      MotoAtlas Solo
                    </span>
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{
                        backgroundColor: gpsFixado ? '#22c55e' : '#f59e0b',
                      }}
                    />
                  </div>
                  <p className="text-[10px] text-slate-400 leading-none">
                    {marcaAtual.nome} • GPS ±{precisaoGps}m
                  </p>
                </div>
              </div>

              {/* Botões rápidos de gaveta (GPX, Offline, Hábitos, Definições) */}
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setVozAtiva((v) => !v)}
                  className={`p-2.5 rounded-xl border transition ${
                    vozAtiva
                      ? 'bg-slate-900/90 border-slate-700 text-sky-400'
                      : 'bg-rose-950/80 border-rose-700 text-rose-300'
                  }`}
                  title="Voz Intercom"
                >
                  {vozAtiva ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
                </button>
                <button
                  onClick={() => setDrawerAberto('gpx')}
                  className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-700 text-amber-400 hover:bg-slate-800"
                  title="Trilhos GPX / KML / Drive"
                >
                  <FolderOpen className="w-5 h-5" />
                </button>
                <button
                  onClick={() => setDrawerAberto('offline')}
                  className={`p-2.5 rounded-xl border ${
                    estadoOffline.ativo
                      ? 'bg-emerald-950/90 border-emerald-600 text-emerald-400'
                      : 'bg-slate-900/90 border-slate-700 text-slate-300'
                  }`}
                  title="Mapas Offline (.pmtiles)"
                >
                  <HardDrive className="w-5 h-5" />
                </button>
                <button
                  onClick={() => setDrawerAberto('definicoes')}
                  className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-700 text-slate-200 hover:bg-slate-800"
                  title="Definições"
                >
                  <Settings className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* SELETOR DE PERFIL DO MOTOCICLISTA (URBAN / STANDARD / TOURING) */}
            <div className="grid grid-cols-3 gap-1.5 bg-slate-900/90 p-1 rounded-2xl border border-slate-800">
              {(
                [
                  { id: 'urban', label: 'Urban Rider', sub: 'Filtragem ágil' },
                  { id: 'standard', label: 'Standard', sub: 'Equilibrado' },
                  { id: 'touring', label: 'Touring', sub: 'Malas / Pendura' },
                ] as const
              ).map((p) => {
                const ativo = perfilCondutor === p.id;
                return (
                  <button
                    key={p.id}
                    onClick={() => setPerfilCondutor(p.id)}
                    className={`py-1.5 px-2 rounded-xl text-left transition flex flex-col items-center justify-center ${
                      ativo
                        ? 'bg-sky-500 text-slate-950 font-extrabold shadow'
                        : 'text-slate-300 hover:bg-slate-800/70'
                    }`}
                  >
                    <span className="text-xs leading-tight">{p.label}</span>
                    <span
                      className={`text-[9px] leading-tight ${
                        ativo ? 'text-slate-900 font-semibold' : 'text-slate-400'
                      }`}
                    >
                      {p.sub}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* BARRA DE PESQUISA DE DESTINO */}
            <form onSubmit={handlePesquisarDestino} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={queryDestino}
                  onChange={(e) => setQueryDestino(e.target.value)}
                  placeholder="Para onde vamos? (ex: Cabo da Roca, EN222...)"
                  className="w-full bg-slate-900/95 border border-slate-700 focus:border-sky-400 rounded-2xl pl-10 pr-9 py-3 text-sm text-white placeholder-slate-400 outline-none shadow-lg"
                />
                {queryDestino && (
                  <button
                    type="button"
                    onClick={() => {
                      setQueryDestino('');
                      setRotasDisponiveis([]);
                      setDestinoSelecionado(null);
                      setDecisaoIA(null);
                    }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={aCalcularRota}
                className="bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-black px-4 rounded-2xl shadow-lg flex items-center justify-center"
              >
                {aCalcularRota ? (
                  <RefreshCw className="w-5 h-5 animate-spin" />
                ) : (
                  <Navigation className="w-5 h-5" />
                )}
              </button>
            </form>

            {/* FAVORITOS RÁPIDOS & ESTRADA LIVRE */}
            {rotasDisponiveis.length === 0 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                <button
                  onClick={iniciarEstradaLivre}
                  className="shrink-0 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-md"
                >
                  <Compass className="w-4 h-4" />
                  Estrada Livre
                </button>
                {favoritos.map((fav) => (
                  <button
                    key={fav.id}
                    onClick={() => handleSelecionarFavorito(fav)}
                    className="shrink-0 bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold px-3 py-2 rounded-xl flex items-center gap-1.5"
                  >
                    <MapPin className="w-3.5 h-3.5 text-sky-400" />
                    {fav.nome}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* PAINEL INFERIOR: CARTÕES DE ROTAS, ANÁLISE IA E BOTÃO ARRANCAR */}
          {rotasDisponiveis.length > 0 && rotaAtiva && (
            <div className="fixed bottom-0 inset-x-0 z-20 bg-slate-950/95 border-t border-slate-800 rounded-t-3xl p-4 pb-6 shadow-2xl backdrop-blur-xl max-h-[58vh] overflow-y-auto">
              {/* Cabeçalho do destino + Guardar Favorito */}
              <div className="flex items-center justify-between mb-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="font-black text-base text-white truncate">
                      {destinoSelecionado?.nome || rotaAtiva.resumo}
                    </h2>
                    <button
                      onClick={handleAdicionarFavoritoAtual}
                      className="text-xs bg-slate-800 hover:bg-slate-700 text-sky-400 px-2 py-0.5 rounded-lg font-semibold shrink-0"
                    >
                      + Fav
                    </button>
                  </div>
                  <p className="text-xs text-slate-400">
                    {rotaAtiva.radaresRota.length} radar(es) •{' '}
                    {rotaAtiva.pontosNegrosRota.length} ponto(s) negro(s) ANSR
                  </p>
                </div>

                {/* Botões de POI rápido antes de arrancar */}
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleTogglePOIsRota('combustivel')}
                    className={`p-2 rounded-xl border text-xs ${
                      categoriaPoiAtiva === 'combustivel'
                        ? 'bg-amber-500 text-slate-950 border-amber-400'
                        : 'bg-slate-900 border-slate-700 text-slate-300'
                    }`}
                    title="Postos de Combustível na Rota"
                  >
                    <Fuel className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleTogglePOIsRota('cafe')}
                    className={`p-2 rounded-xl border text-xs ${
                      categoriaPoiAtiva === 'cafe'
                        ? 'bg-amber-500 text-slate-950 border-amber-400'
                        : 'bg-slate-900 border-slate-700 text-slate-300'
                    }`}
                    title="Paragens Café / Restaurante"
                  >
                    <Coffee className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Cartões de Rotas Alternativas (Rápida / Sem Portagens / Sinuosa) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-3">
                {rotasDisponiveis.map((r) => {
                  const selecionada = r.id === rotaAtiva.id;
                  const recomendadaIA = decisaoIA?.rota_escolhida_id === r.id;
                  return (
                    <button
                      key={r.id}
                      onClick={() => {
                        setRotaAtivaId(r.id);
                        setTipoRotaPreferida(r.tipoVia);
                        analisarCondicoesConducao(r.coordenadas)
                          .then((c) => setCondicoesConducao(c))
                          .catch(() => {});
                      }}
                      className={`p-3 rounded-2xl border text-left transition relative ${
                        selecionada
                          ? 'bg-sky-500/15 border-sky-400 shadow-lg'
                          : 'bg-slate-900/90 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <span className="text-[11px] font-black uppercase tracking-wider text-sky-400">
                          {r.tipoVia === 'rapida'
                            ? 'Rápida'
                            : r.tipoVia === 'sem_portagens'
                            ? 'Sem Portagens'
                            : 'Sinuosa / Curvas'}
                        </span>
                        {recomendadaIA && (
                          <span className="text-[9px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 px-1.5 py-0.5 rounded-md">
                            IA
                          </span>
                        )}
                      </div>
                      <div className="flex items-baseline gap-2">
                        <span className="text-xl font-black text-white">
                          {r.tempoEstimadoMin} min
                        </span>
                        <span className="text-xs font-semibold text-slate-400">
                          {r.distanciaKm} km
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-300 truncate mt-0.5">
                        {r.resumo}
                      </p>
                      <div className="flex items-center gap-2 mt-1.5 text-[10px]">
                        {r.temPortagens ? (
                          <span className="text-amber-400 font-semibold">Portagens</span>
                        ) : (
                          <span className="text-emerald-400 font-semibold">Sem portagens</span>
                        )}
                        {r.atrasoTransitoMin > 0 && (
                          <span className="text-rose-400 font-semibold">
                            +{r.atrasoTransitoMin}m trânsito
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Bloco de Inteligência Artificial & Condições da Estrada */}
              {(decisaoIA || condicoesConducao) && (
                <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3 mb-3 space-y-2">
                  {decisaoIA && (
                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-bold text-sky-400 mb-0.5">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{decisaoIA.etiqueta_curta}</span>
                      </div>
                      <p className="text-xs text-slate-200 leading-relaxed">
                        {decisaoIA.justificacao}
                      </p>
                    </div>
                  )}

                  {condicoesConducao && (
                    <div className="pt-1.5 border-t border-slate-800 flex flex-wrap items-center gap-2 text-[11px]">
                      <span
                        className={`px-2 py-0.5 rounded-md font-bold ${
                          condicoesConducao.nivelRiscoGlobal === 'alto'
                            ? 'bg-rose-500/20 text-rose-300'
                            : condicoesConducao.nivelRiscoGlobal === 'moderado'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-emerald-500/20 text-emerald-300'
                        }`}
                      >
                        {condicoesConducao.resumoCurto}
                      </span>
                      {condicoesConducao.alertas.slice(0, 2).map((al, i) => (
                        <span key={i} className="text-slate-300">
                          • {al}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Botão Principal ARRANCAR */}
              <button
                onClick={iniciarNavegacaoGuiada}
                style={{ backgroundColor: marcaAtual.corPrimaria }}
                className="w-full py-4 rounded-2xl font-black text-lg text-slate-950 shadow-xl flex items-center justify-center gap-2.5 active:scale-[0.99] transition"
              >
                <Navigation className="w-6 h-6 fill-slate-950" />
                ARRANCAR NAVEGAÇÃO
              </button>
            </div>
          )}
        </>
      )}

      {/* ===================================================================== */}
      {/* 2. MODO NAVEGAÇÃO ATIVA & MODO ESTRADA LIVRE (COCKPIT)                */}
      {/* ===================================================================== */}
      {modoApp !== 'planeamento' && (
        <>
          {/* CARTÃO SUPERIOR DE MANOBRA (ALTO CONTRASTE + AMPLIADO EM FULLSCREEN) */}
          <div className="relative z-20 p-3 pt-4 flex flex-col gap-2">
            {modoApp === 'navegacao' && passoAtualNav ? (
              <div
                className={`bg-slate-950/95 border-2 border-sky-400/80 rounded-3xl shadow-2xl backdrop-blur-xl transition-all ${
                  modoFullScreen ? 'p-5' : 'p-3.5'
                }`}
              >
                <div className="flex items-center gap-4">
                  <div
                    className={`bg-sky-500 text-slate-950 rounded-2xl flex items-center justify-center shrink-0 shadow-lg ${
                      modoFullScreen ? 'w-24 h-24' : 'w-16 h-16'
                    }`}
                  >
                    <ManeuverIcon
                      tipoManobra={passoAtualNav.tipoManobra}
                      className={modoFullScreen ? 'w-16 h-16' : 'w-10 h-10'}
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div
                      className={`font-black text-sky-400 tracking-tight leading-none ${
                        modoFullScreen ? 'text-5xl mb-1.5' : 'text-3xl mb-1'
                      }`}
                    >
                      {formatarDistancia(distanciaProximoPasso)}
                    </div>
                    <p
                      className={`font-extrabold text-white leading-tight line-clamp-2 ${
                        modoFullScreen ? 'text-2xl' : 'text-base'
                      }`}
                    >
                      {passoAtualNav.instrucao}
                    </p>
                    {passoAtualNav.rua && (
                      <p
                        className={`text-amber-300 font-bold truncate mt-0.5 ${
                          modoFullScreen ? 'text-lg' : 'text-xs'
                        }`}
                      >
                        {passoAtualNav.rua}
                      </p>
                    )}
                  </div>
                </div>

                {/* Assistente de Faixas de Rodagem */}
                {passoAtualNav.faixas && passoAtualNav.faixas.length > 0 && (
                  <div className="mt-2.5 pt-2 border-t border-slate-800 flex justify-center">
                    <LaneGuidanceBar faixas={passoAtualNav.faixas} />
                  </div>
                )}

                {aRecalcularRota && (
                  <div className="mt-2 bg-amber-500/20 border border-amber-400/50 text-amber-200 text-xs font-bold px-3 py-1.5 rounded-xl flex items-center gap-2">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    A recalcular trajeto...
                  </div>
                )}
              </div>
            ) : (
              /* Cabeçalho Modo Estrada Livre */
              <div
                className={`bg-slate-950/95 border-2 border-amber-400/80 rounded-3xl shadow-2xl flex items-center justify-between ${
                  modoFullScreen ? 'p-5' : 'p-3.5'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="bg-amber-500 text-slate-950 p-3 rounded-2xl">
                    <Compass className={modoFullScreen ? 'w-10 h-10' : 'w-7 h-7'} />
                  </div>
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-wider text-amber-400">
                      Estrada Livre • Copiloto Ativo
                    </span>
                    <h2
                      className={`font-black text-white leading-tight ${
                        modoFullScreen ? 'text-2xl' : 'text-base'
                      }`}
                    >
                      {infoViaLivre?.nomeVia || 'A detetar via atual...'}
                    </h2>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-xs font-bold text-slate-400">Rumo</span>
                  <div className="text-xl font-black text-amber-400">
                    {grausParaPontoCardeal(headingGraus)} ({headingGraus}°)
                  </div>
                </div>
              </div>
            )}

            {/* BANNERS DE ALERTA CRÍTICO: RADAR SINCRO / PONTO NEGRO ANSR */}
            {radarProximoHUD && (
              <div className="bg-rose-600 text-white px-4 py-3 rounded-2xl shadow-2xl flex items-center justify-between border-2 border-white animate-pulse">
                <div className="flex items-center gap-3">
                  <Radio className="w-7 h-7 shrink-0" />
                  <div>
                    <div className="font-black text-base uppercase">
                      Radar {radarProximoHUD.radar.via} • {radarProximoHUD.distanciaMetros} m
                    </div>
                    <div className="text-xs font-semibold text-rose-100">
                      {radarProximoHUD.radar.local}
                    </div>
                  </div>
                </div>
                <div className="w-12 h-12 rounded-full bg-white text-slate-950 border-4 border-rose-800 flex items-center justify-center font-black text-lg shrink-0">
                  {radarProximoHUD.radar.limiteKmh}
                </div>
              </div>
            )}

            {pontoNegroProximo && !radarProximoHUD && (
              <div className="bg-amber-500 text-slate-950 px-4 py-2.5 rounded-2xl shadow-xl flex items-center gap-3 border border-amber-200">
                <AlertTriangle className="w-6 h-6 shrink-0" />
                <div className="min-w-0">
                  <div className="font-black text-xs uppercase">
                    Ponto Negro ANSR ({pontoNegroProximo.distanciaMetros} m) •{' '}
                    {pontoNegroProximo.ponto.via}
                  </div>
                  <div className="text-xs font-bold truncate">
                    {pontoNegroProximo.ponto.riscoMotociclistas}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* CONTROLOS LATERAIS FLUTUANTES (FULLSCREEN, VOZ, MARCAR RADAR, POIs) */}
          <div className="fixed right-3 top-1/2 -translate-y-1/2 z-20 flex flex-col gap-2">
            <button
              onClick={() => setModoFullScreen((fs) => !fs)}
              className="p-3 rounded-2xl bg-slate-950/90 border border-slate-700 text-sky-400 shadow-xl"
              title="Modo Full-Screen (+30% leitura)"
            >
              {modoFullScreen ? (
                <Minimize2 className="w-6 h-6" />
              ) : (
                <Maximize2 className="w-6 h-6" />
              )}
            </button>

            <button
              onClick={() => setVozAtiva((v) => !v)}
              className={`p-3 rounded-2xl border shadow-xl ${
                vozAtiva
                  ? 'bg-slate-950/90 border-slate-700 text-white'
                  : 'bg-rose-950/90 border-rose-600 text-rose-300'
              }`}
              title="Som Intercom"
            >
              {vozAtiva ? <Volume2 className="w-6 h-6" /> : <VolumeX className="w-6 h-6" />}
            </button>

            <button
              onClick={handleMarcarRadarPessoal}
              className="p-3 rounded-2xl bg-slate-950/90 border border-rose-500/60 text-rose-400 shadow-xl"
              title="Marcar Radar neste local"
            >
              <ShieldAlert className="w-6 h-6" />
            </button>

            {modoApp === 'navegacao' && (
              <button
                onClick={() =>
                  handleTogglePOIsRota(
                    categoriaPoiAtiva === 'combustivel' ? 'cafe' : 'combustivel'
                  )
                }
                disabled={aProcurarPois}
                className="p-3 rounded-2xl bg-slate-950/90 border border-amber-500/60 text-amber-400 shadow-xl"
                title="Bombas / Café na Rota"
              >
                <Fuel className="w-6 h-6" />
              </button>
            )}
          </div>

          {/* PAINEL INFERIOR DO COCKPIT: VELOCÍMETRO, LIMITE, INCLINAÇÃO E ETA */}
          <div className="fixed bottom-0 inset-x-0 z-20 p-3 pb-5 bg-gradient-to-t from-slate-950 via-slate-950/95 to-transparent">
            <div className="bg-slate-900/95 border border-slate-800 rounded-3xl p-3.5 shadow-2xl flex items-center justify-between gap-3">
              {/* Velocímetro Digital + Sinal Limite */}
              <div className="flex items-center gap-3">
                <div
                  className={`rounded-2xl px-3.5 py-2 border-2 flex flex-col items-center justify-center min-w-[88px] ${
                    excessoVelocidade
                      ? 'bg-rose-950/90 border-rose-500 text-rose-400'
                      : 'bg-slate-950 border-slate-700 text-white'
                  }`}
                >
                  <span
                    className={`font-black leading-none tracking-tighter ${
                      modoFullScreen ? 'text-5xl' : 'text-4xl'
                    }`}
                  >
                    {velocidadeKmh}
                  </span>
                  <span className="text-[10px] font-bold uppercase text-slate-400 mt-0.5">
                    km/h
                  </span>
                </div>

                {/* Sinal Circular de Limite de Velocidade */}
                <div
                  className={`rounded-full bg-white text-slate-950 border-4 border-rose-600 flex items-center justify-center font-black shadow-lg shrink-0 ${
                    modoFullScreen ? 'w-16 h-16 text-2xl' : 'w-12 h-12 text-lg'
                  }`}
                >
                  {limiteVelocidadeAtual}
                </div>
              </div>

              {/* Telemetria de Inclinação / Altitude ou ETA */}
              {!modoFullScreen && (
                <div className="flex flex-col items-center text-center">
                  {dadosSensor.sensorAtivo ? (
                    <>
                      <div className="flex items-center gap-1 text-sky-400 font-black text-base">
                        <Activity className="w-4 h-4" />
                        <span>{Math.abs(dadosSensor.anguloInclinacao)}°</span>
                      </div>
                      <span className="text-[10px] text-slate-400">
                        Máx {dadosSensor.inclinacaoMaxima}° • {dadosSensor.forcaG.toFixed(1)}G
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="text-xs font-bold text-slate-300">
                        {altitudeMetros !== undefined ? `${altitudeMetros} m` : perfilCondutor.toUpperCase()}
                      </span>
                      <span className="text-[10px] text-emerald-400 font-semibold flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                        Caixa Negra
                      </span>
                    </>
                  )}
                </div>
              )}

              {/* ETA / Distância Restante + Botão Terminar */}
              <div className="flex items-center gap-2.5">
                {modoApp === 'navegacao' && (
                  <div className="text-right">
                    <div
                      className={`font-black text-emerald-400 leading-none ${
                        modoFullScreen ? 'text-2xl' : 'text-lg'
                      }`}
                    >
                      {tempoRestanteMin} min
                    </div>
                    <div className="text-xs font-bold text-slate-400">
                      {distanciaRestanteKm} km
                    </div>
                  </div>
                )}

                <button
                  onClick={terminarSessaoAtiva}
                  className="bg-rose-600 hover:bg-rose-500 text-white font-black text-xs px-3.5 py-3 rounded-2xl shadow-lg uppercase tracking-wide"
                >
                  Terminar
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ===================================================================== */}
      {/* 3. GAVETA LATERAL / MODAL (GPX, OFFLINE, HÁBITOS, DEFINIÇÕES)          */}
      {/* ===================================================================== */}
      {drawerAberto && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-end sm:items-center justify-center p-3">
          <div className="bg-slate-900 border border-slate-700 w-full max-w-lg rounded-3xl p-5 max-h-[85vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-800">
              <div className="flex gap-2">
                {(
                  [
                    { id: 'gpx', label: 'Trilhos GPX' },
                    { id: 'offline', label: 'Offline' },
                    { id: 'habitos', label: 'Hábitos IA' },
                    { id: 'definicoes', label: 'Definições' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setDrawerAberto(tab.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                      drawerAberto === tab.id
                        ? 'bg-sky-500 text-slate-950'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <button
                onClick={() => setDrawerAberto(null)}
                className="p-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* ABA 1: TRILHOS GPX / KML / KMZ & GOOGLE DRIVE */}
            {drawerAberto === 'gpx' && (
              <div className="space-y-4">
                <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4">
                  <h3 className="font-bold text-sm text-white mb-1">
                    Importar Ficheiro Local (.gpx, .kml, .kmz)
                  </h3>
                  <p className="text-xs text-slate-400 mb-3">
                    Carrega trilhos criados no MotoAtlas Studio ou Google Earth.
                  </p>
                  <label className="cursor-pointer bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs px-4 py-2.5 rounded-xl inline-flex items-center gap-2">
                    <Upload className="w-4 h-4" />
                    Escolher Ficheiro Trilho
                    <input
                      type="file"
                      accept=".gpx,.kml,.kmz"
                      onChange={handleImportarFicheiroTrilho}
                      className="hidden"
                    />
                  </label>
                </div>

                {/* Sincronização Google Drive */}
                <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-sm text-white flex items-center gap-2">
                      <Cloud className="w-4 h-4 text-sky-400" />
                      Google Drive (Trilhos & Caixa Negra)
                    </h3>
                    {driveToken && (
                      <span className="text-[10px] font-bold text-emerald-400 bg-emerald-950 px-2 py-0.5 rounded-md">
                        Ligado
                      </span>
                    )}
                  </div>

                  <button
                    onClick={handleConectarGoogleDrive}
                    disabled={aSincronizarDrive}
                    className="w-full bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs py-2.5 rounded-xl flex items-center justify-center gap-2"
                  >
                    {aSincronizarDrive ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <Cloud className="w-4 h-4" />
                    )}
                    {driveToken ? 'Atualizar Lista & Sincronizar Logs' : 'Ligar ao Google Drive'}
                  </button>

                  {statusSyncMsg && (
                    <p className="text-xs text-emerald-400 font-semibold">{statusSyncMsg}</p>
                  )}

                  {driveArquivosGpx.length > 0 && (
                    <div className="space-y-1.5 max-h-40 overflow-y-auto">
                      {driveArquivosGpx.map((f) => (
                        <button
                          key={f.id}
                          onClick={() => handleCarregarGpxDoDrive(f)}
                          className="w-full bg-slate-900 hover:bg-slate-800 border border-slate-800 p-2.5 rounded-xl flex items-center justify-between text-left"
                        >
                          <span className="text-xs font-semibold text-white truncate">
                            {f.name}
                          </span>
                          <ChevronRight className="w-4 h-4 text-sky-400 shrink-0" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Lista de Trilhos Salvos Localmente */}
                {trilhosGpxSalvos.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase text-slate-400">
                      Trilhos Guardados no Dispositivo
                    </h4>
                    {trilhosGpxSalvos.map((t) => (
                      <div
                        key={t.id}
                        className="bg-slate-950 border border-slate-800 p-3 rounded-2xl flex items-center justify-between gap-2"
                      >
                        <button
                          onClick={() => {
                            const rc = converterGPXParaRotaCompleta(t, todosRadares);
                            setRotasDisponiveis([rc]);
                            setRotaAtivaId(rc.id);
                            setDestinoSelecionado({
                              lat: t.coordenadas[t.coordenadas.length - 1][0],
                              lng: t.coordenadas[t.coordenadas.length - 1][1],
                              nome: t.nome,
                            });
                            setDrawerAberto(null);
                          }}
                          className="text-left flex-1 min-w-0"
                        >
                          <div className="font-bold text-sm text-white truncate">{t.nome}</div>
                          <div className="text-xs text-slate-400">
                            {t.distanciaKm} km • Importado em {t.dataImportacao}
                          </div>
                        </button>
                        <button
                          onClick={() =>
                            setTrilhosGpxSalvos((prev) => prev.filter((item) => item.id !== t.id))
                          }
                          className="p-2 text-slate-500 hover:text-rose-400"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ABA 2: MAPAS OFFLINE (.PMTILES) */}
            {drawerAberto === 'offline' && (
              <div className="space-y-4">
                <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4">
                  <h3 className="font-bold text-sm text-white mb-1">
                    Mapas Vetoriais Offline (.pmtiles)
                  </h3>
                  <p className="text-xs text-slate-400 mb-3">
                    Ideal para serras e zonas sem rede móvel em Portugal e Espanha.
                  </p>

                  {estadoOffline.ativo ? (
                    <div className="bg-emerald-950/60 border border-emerald-700/60 rounded-xl p-3 flex items-center justify-between">
                      <div>
                        <div className="text-xs font-black text-emerald-300 flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4" />
                          {estadoOffline.nomeFicheiro}
                        </div>
                        <div className="text-[11px] text-emerald-400/80">
                          {estadoOffline.tamanhoMB} MB carregados
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          removerMapaOffline();
                          setEstadoOffline(obterEstadoMapaOffline());
                        }}
                        className="text-xs font-bold text-rose-400 hover:underline"
                      >
                        Remover
                      </button>
                    </div>
                  ) : (
                    <label className="cursor-pointer bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs px-4 py-2.5 rounded-xl inline-flex items-center gap-2">
                      <HardDrive className="w-4 h-4" />
                      Carregar Ficheiro .pmtiles
                      <input
                        type="file"
                        accept=".pmtiles"
                        onChange={handleImportarPMTiles}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              </div>
            )}

            {/* ABA 3: APRENDIZAGEM DE HÁBITOS */}
            {drawerAberto === 'habitos' && (
              <div className="space-y-3">
                <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4">
                  <h3 className="font-bold text-sm text-white mb-2">
                    Perfil Aprendido pelo Copiloto IA
                  </h3>
                  <div className="grid grid-cols-2 gap-2 text-xs mb-3">
                    <div className="bg-slate-900 p-2.5 rounded-xl">
                      <span className="text-slate-400 block">Viagens registadas</span>
                      <span className="text-lg font-black text-white">
                        {perfilHabitos.totalViagens}
                      </span>
                    </div>
                    <div className="bg-slate-900 p-2.5 rounded-xl">
                      <span className="text-slate-400 block">Perfil dominante</span>
                      <span className="text-lg font-black text-sky-400 uppercase">
                        {perfilHabitos.perfilMaisUsado}
                      </span>
                    </div>
                  </div>
                  {perfilHabitos.viasFrequentes.length > 0 && (
                    <div>
                      <span className="text-xs text-slate-400 block mb-1">
                        Eixos preferidos automaticamente:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {perfilHabitos.viasFrequentes.slice(0, 6).map((v) => (
                          <span
                            key={v.via}
                            className="bg-slate-800 text-sky-300 text-xs font-bold px-2.5 py-1 rounded-lg"
                          >
                            {v.via} ({v.contagem}x)
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ABA 4: DEFINIÇÕES (MARCA MOTA, CHAVES API, GOOGLE DRIVE) */}
            {drawerAberto === 'definicoes' && (
              <div className="space-y-4">
                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1.5">
                    Marca da Mota (Tema do Cockpit)
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 max-h-36 overflow-y-auto pr-1">
                    {MARCAS_MOTA.map((m) => (
                      <button
                        key={m.id}
                        onClick={() => setMarcaId(m.id)}
                        className={`p-2 rounded-xl border text-left text-xs font-bold flex items-center gap-2 ${
                          marcaId === m.id
                            ? 'bg-slate-800 border-sky-400 text-white'
                            : 'bg-slate-950 border-slate-800 text-slate-400'
                        }`}
                      >
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: m.corPrimaria }}
                        />
                        <span className="truncate">{m.nome}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">
                    Chave API Google Gemini (Decisão Inteligente de Rota)
                  </label>
                  <input
                    type="password"
                    value={geminiApiKey}
                    onChange={(e) => setGeminiApiKey(e.target.value)}
                    placeholder="AIzaSy..."
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">
                    Chave API TomTom Traffic (Opcional • Trânsito Real)
                  </label>
                  <input
                    type="password"
                    value={tomtomApiKey}
                    onChange={(e) => setTomtomApiKey(e.target.value)}
                    placeholder="Chave TomTom..."
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                  />
                </div>

                <div className="pt-2 border-t border-slate-800 space-y-2">
                  <label className="text-xs font-bold text-slate-300 block">
                    Google OAuth Client ID (Drive Sync & Caixa Negra)
                  </label>
                  <input
                    type="text"
                    value={configDrive.clientId}
                    onChange={(e) => {
                      const atualizada = { ...configDrive, clientId: e.target.value };
                      setConfigDrive(atualizada);
                      guardarConfigAutoSync(atualizada);
                    }}
                    placeholder="123456789-xxxx.apps.googleusercontent.com"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
                  />
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-xs text-slate-300">
                      Auto-Sync Caixa Negra ao terminar viagem
                    </span>
                    <input
                      type="checkbox"
                      checked={configDrive.ativo}
                      onChange={(e) => {
                        const atualizada = { ...configDrive, ativo: e.target.checked };
                        setConfigDrive(atualizada);
                        guardarConfigAutoSync(atualizada);
                      }}
                      className="w-4 h-4 accent-sky-500"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default App;