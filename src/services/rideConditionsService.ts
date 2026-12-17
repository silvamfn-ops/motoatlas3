import { AlertaTelemetria } from './telemetryService';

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
