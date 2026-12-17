import { AlertaTelemetria } from './telemetryService';
import { IncidenteTransito } from './trafficService';

export type NivelTrafegoLog = 'livre' | 'moderado' | 'lento' | 'parado';

export interface SnapshotCondicoes {
  tempC: number | null;
  windKmh: number | null;
  humidityPct: number | null;
  weatherCode: number | null;
  weatherText: string | null;
  trafficLevel: NivelTrafegoLog | null;
  trafficSource: string | null;
}

export interface CondicoesClimaticasLog {
  lat: number;
  lng: number;
  tempC: number | null;
  ventoKmh: number | null;
  humidadePct: number | null;
  weatherCode: number | null;
  estadoTexto: string;
  timestampMs: number;
}

function interpretarCodigoWMO(code: number): string {
  if (code === 0) return 'Céu limpo';
  if (code <= 3) return 'Parcialmente nublado';
  if (code === 45 || code === 48) return 'Nevoeiro';
  if (code >= 51 && code <= 57) return 'Chuvisco';
  if (code >= 61 && code <= 67) return 'Chuva';
  if (code >= 71 && code <= 77) return 'Neve';
  if (code >= 80 && code <= 82) return 'Aguaceiros';
  if (code >= 95) return 'Trovoada';
  return 'Nublado';
}

export async function obterClimaAtualOpenMeteo(
  lat: number,
  lng: number
): Promise<CondicoesClimaticasLog | null> {
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(
      4
    )}&longitude=${lng.toFixed(
      4
    )}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&timezone=auto`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    const cur = data?.current;
    if (!cur) return null;

    const weatherCode =
      typeof cur.weather_code === 'number' ? cur.weather_code : null;
    const estadoTexto =
      weatherCode !== null ? interpretarCodigoWMO(weatherCode) : 'Nublado';

    const resultado: CondicoesClimaticasLog = {
      lat,
      lng,
      tempC:
        typeof cur.temperature_2m === 'number'
          ? Math.round(cur.temperature_2m)
          : null,
      ventoKmh:
        typeof cur.wind_speed_10m === 'number'
          ? Math.round(cur.wind_speed_10m)
          : null,
      humidadePct:
        typeof cur.relative_humidity_2m === 'number'
          ? Math.round(cur.relative_humidity_2m)
          : null,
      weatherCode,
      estadoTexto,
      timestampMs: Date.now(),
    };

    if (resultado.tempC !== null && resultado.ventoKmh !== null) {
      rideConditionsBuffer.atualizarMeteo({
        tempC: resultado.tempC,
        windKmh: resultado.ventoKmh,
        humidityPct: resultado.humidadePct ?? undefined,
        weatherCode: resultado.weatherCode ?? undefined,
        weatherText: resultado.estadoTexto,
      });
    }

    return resultado;
  } catch {
    return null;
  }
}

export function avaliarTrafegoInstantaneo(params: {
  lat: number;
  lng: number;
  speedKmh: number;
  limiteViaKmh: number;
  incidentesProximos: IncidenteTransito[];
  nivelRota?: NivelTrafegoLog;
  temTomTom: boolean;
}): { nivel: NivelTrafegoLog; fonte: string } {
  const { speedKmh, limiteViaKmh, incidentesProximos, nivelRota, temTomTom } =
    params;

  let nivel: NivelTrafegoLog = nivelRota || 'livre';

  if (incidentesProximos && incidentesProximos.length > 0) {
    const temCorteOuParado = incidentesProximos.some(
      (i) => i.tipo === 'corte_estrada' || i.tipo === 'acidente'
    );
    if (temCorteOuParado && speedKmh < 15) {
      nivel = 'parado';
    } else if (speedKmh > 0 && limiteViaKmh >= 50 && speedKmh < limiteViaKmh * 0.4) {
      nivel = 'lento';
    } else if (nivel === 'livre') {
      nivel = 'moderado';
    }
  } else if (limiteViaKmh >= 70 && speedKmh > 2 && speedKmh < 25) {
    nivel = 'lento';
  }

  const fonte = temTomTom ? 'tomtom+gps' : 'gps/osm';
  rideConditionsBuffer.atualizarTrafego(nivel, fonte);
  return { nivel, fonte };
}

class RideConditionsBuffer {
  private condicoesAtuais: SnapshotCondicoes = {
    tempC: null,
    windKmh: null,
    humidityPct: null,
    weatherCode: null,
    weatherText: null,
    trafficLevel: null,
    trafficSource: null,
  };

  private alertasPendentes: AlertaTelemetria[] = [];

  atualizarMeteo(dados: {
    tempC: number;
    windKmh: number;
    humidityPct?: number;
    weatherCode?: number;
    weatherText: string;
  }): void {
    this.condicoesAtuais.tempC = dados.tempC;
    this.condicoesAtuais.windKmh = dados.windKmh;
    this.condicoesAtuais.humidityPct = dados.humidityPct ?? null;
    this.condicoesAtuais.weatherCode = dados.weatherCode ?? null;
    this.condicoesAtuais.weatherText = dados.weatherText;
  }

  atualizarTrafego(nivel: NivelTrafegoLog, fonte = 'tomtom/osm'): void {
    this.condicoesAtuais.trafficLevel = nivel;
    this.condicoesAtuais.trafficSource = fonte;
  }

  registarAlerta(alerta: AlertaTelemetria): void {
    const jaExiste = this.alertasPendentes.some(
      (a) => a.tipo === alerta.tipo && a.descricao === alerta.descricao
    );
    if (!jaExiste) {
      this.alertasPendentes.push(alerta);
    }
  }

  consumirSnapshotParaLog(): SnapshotCondicoes & { alerts: AlertaTelemetria[] } {
    const alerts = [...this.alertasPendentes];
    this.alertasPendentes = [];
    return {
      ...this.condicoesAtuais,
      alerts,
    };
  }
}

export const rideConditionsBuffer = new RideConditionsBuffer();
