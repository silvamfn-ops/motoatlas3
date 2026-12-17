const STORAGE_KEY_OFFSET = 'motoatlas_lean_zero_offset_deg';

export class LeanSensorManager {
  private currentLeanDeg: number | null = null;
  private rawBetaDeg: number = 0;
  private zeroOffsetDeg: number = 0;
  private isListening = false;
  private readonly alpha = 0.25;

  constructor() {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(STORAGE_KEY_OFFSET);
      if (saved !== null && !Number.isNaN(Number(saved))) {
        this.zeroOffsetDeg = Number(saved);
      }
    }
  }

  async solicitarPermissaoEIniciar(): Promise<boolean> {
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      return false;
    }

    const DOE = DeviceOrientationEvent as any;
    if (typeof DOE.requestPermission === 'function') {
      try {
        const res = await DOE.requestPermission();
        if (res !== 'granted') return false;
      } catch {
        return false;
      }
    }

    if (!this.isListening) {
      window.addEventListener('deviceorientation', this.handleOrientation, true);
      this.isListening = true;
    }
    return true;
  }

  parar(): void {
    if (this.isListening) {
      window.removeEventListener('deviceorientation', this.handleOrientation, true);
      this.isListening = false;
    }
    this.currentLeanDeg = null;
  }

  calibrarZero(): number {
    this.zeroOffsetDeg = this.rawBetaDeg;
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEY_OFFSET, String(this.zeroOffsetDeg));
    }
    this.currentLeanDeg = 0;
    return this.zeroOffsetDeg;
  }

  getInclinacaoAtual(): number | null {
    return this.currentLeanDeg;
  }

  private handleOrientation = (event: DeviceOrientationEvent): void => {
    if (typeof event.beta !== 'number' || !Number.isFinite(event.beta)) return;

    const orientationAngle =
      (window.screen?.orientation?.angle ?? (window as any).orientation ?? 90) as number;
    const sign = orientationAngle === -90 || orientationAngle === 270 ? -1 : 1;

    this.rawBetaDeg = event.beta * sign;
    const calibrated = this.rawBetaDeg - this.zeroOffsetDeg;
    const clamped = Math.max(-65, Math.min(65, calibrated));

    if (this.currentLeanDeg === null) {
      this.currentLeanDeg = Number(clamped.toFixed(1));
    } else {
      const smoothed = this.currentLeanDeg + this.alpha * (clamped - this.currentLeanDeg);
      this.currentLeanDeg = Number(smoothed.toFixed(1));
    }
  };
}

export const leanSensor = new LeanSensorManager();
