import React from 'react';
import { DecisaoRotaIA } from '../services/aiRouteService';
import {
  PERFIS_CONDUTOR_CONFIG,
  PerfilCondutorMota,
  RotaCompleta,
} from '../services/routingService';

export type ModoNavegacao = 'ia' | 'rapida' | 'sem_portagens' | 'sinuosa';

interface AiRouteSelectorProps {
  modoAtivo: ModoNavegacao;
  onChangeModo: (modo: ModoNavegacao) => void;
  perfilCondutor?: PerfilCondutorMota;
  onChangePerfilCondutor?: (perfil: PerfilCondutorMota) => void;
  decisaoIA: DecisaoRotaIA | null;
  carregandoIA: boolean;
  rotaSelecionada?: RotaCompleta;
  autonomiaRestanteKm: number;
  onIniciarNavegacao: () => void;
  onOuvirResumoIA: () => void;
}

export function formatarDuracaoHorasMin(totalMinutos: number): string {
  const minArred = Math.max(1, Math.round(totalMinutos || 0));
  const horas = Math.floor(minArred / 60);
  const mins = minArred % 60;
  if (horas === 0) return `${mins} min`;
  if (mins === 0) return `${horas}h`;
  return `${horas}h ${mins.toString().padStart(2, '0')}m`;
}

export const AiRouteSelector: React.FC<AiRouteSelectorProps> = ({
  modoAtivo,
  onChangeModo,
  perfilCondutor = 'standard',
  onChangePerfilCondutor,
  decisaoIA,
  carregandoIA,
  rotaSelecionada,
  autonomiaRestanteKm,
  onIniciarNavegacao,
  onOuvirResumoIA,
}) => {
  const modos: Array<{ id: ModoNavegacao; label: string; icon: string; desc: string }> = [
    { id: 'ia', label: 'IA Waze', icon: '✨', desc: 'Otimizada' },
    { id: 'rapida', label: 'Rápida', icon: '⚡', desc: 'Menor tempo' },
    { id: 'sem_portagens', label: 'S/ Portagens', icon: '💶', desc: 'Económica' },
    { id: 'sinuosa', label: 'Touring', icon: '🏍️', desc: 'Curvas' },
  ];

  const perfisLista: PerfilCondutorMota[] = ['urban', 'standard', 'touring'];

  const qtdPontosNegros = rotaSelecionada?.pontosNegrosRota?.length || 0;
  const qtdRadares = rotaSelecionada?.radaresRota?.length || 0;
  const qtdIncidentes = rotaSelecionada?.incidentesTransitoRota?.length || 0;
  const atrasoTransito = rotaSelecionada?.atrasoTransitoMin || 0;
  const precisaReabastecer =
    rotaSelecionada && rotaSelecionada.distanciaKm > autonomiaRestanteKm - 30;

  const etaFormatada = rotaSelecionada
    ? new Date(Date.now() + rotaSelecionada.tempoEstimadoMin * 60_000).toLocaleTimeString('pt-PT', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <div className="bg-[#090d16]/98 backdrop-blur-md text-slate-100 p-3 space-y-2.5 h-full flex flex-col justify-between overflow-y-auto border-r border-white/10">
      {/* Seletor Premium do Perfil do Condutor */}
      {onChangePerfilCondutor && (
        <div className="bg-[#050810] border border-white/10 rounded-xl p-1 flex items-center justify-between gap-1 shadow-inner">
          {perfisLista.map((pId) => {
            const cfg = PERFIS_CONDUTOR_CONFIG[pId];
            const ativo = perfilCondutor === pId;
            return (
              <button
                key={pId}
                type="button"
                onClick={() => onChangePerfilCondutor(pId)}
                className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-extrabold flex items-center justify-center gap-1.5 transition-all ${
                  ativo
                    ? 'bg-gradient-to-b from-sky-400 to-sky-500 text-slate-950 shadow-md shadow-sky-500/20'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                }`}
              >
                <span>{cfg.icone}</span>
                <span className="truncate">{cfg.nome}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Cartões de Tipo de Rota estilo Cockpit Motorsport */}
      <div className="grid grid-cols-2 gap-2">
        {modos.map((m) => {
          const ativo = modoAtivo === m.id;
          return (
            <button
              key={m.id}
              onClick={() => onChangeModo(m.id)}
              className={`flex flex-col items-start justify-center px-3 py-2 rounded-xl transition-all min-h-[48px] border ${
                ativo
                  ? 'bg-gradient-to-br from-amber-500/20 via-amber-500/10 to-slate-900 border-amber-400 text-white shadow-[0_0_16px_rgba(245,158,11,0.18)]'
                  : 'bg-[#101624] text-slate-300 border-white/10 hover:border-white/20 hover:bg-[#151d30]'
              }`}
            >
              <div className="flex items-center gap-1.5 w-full">
                <span className="text-sm">{m.icon}</span>
                <span className={`text-xs sm:text-sm font-extrabold truncate ${ativo ? 'text-amber-300' : 'text-slate-100'}`}>
                  {m.label}
                </span>
                {ativo && (
                  <span className="ml-auto w-2 h-2 rounded-full bg-amber-400 shadow-[0_0_6px_#fbbf24]" />
                )}
              </div>
              <span className="text-[10px] font-semibold text-slate-400 pl-5">
                {m.desc}
              </span>
            </button>
          );
        })}
      </div>

      {modoAtivo === 'ia' && (
        <div className="bg-[#101624] border border-amber-500/40 rounded-2xl p-2.5 space-y-2 shadow-lg">
          {carregandoIA ? (
            <div className="flex items-center gap-2 text-xs font-bold text-amber-300 animate-pulse py-1">
              <span>✨</span>
              <span>
                A otimizar trajeto ({PERFIS_CONDUTOR_CONFIG[perfilCondutor].nome}) com trânsito e clima...
              </span>
            </div>
          ) : decisaoIA ? (
            <>
              <div className="text-xs sm:text-sm font-extrabold text-amber-400">
                ✨ {decisaoIA.etiqueta_curta}
              </div>

              <p className="text-xs text-slate-200 leading-snug font-medium">
                {decisaoIA.justificacao}
              </p>

              {decisaoIA.clima_rota_escolhida && decisaoIA.clima_rota_escolhida.length > 0 && (
                <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                  {decisaoIA.clima_rota_escolhida.map((c, idx) => (
                    <div
                      key={idx}
                      className="bg-[#050810] rounded-lg p-1.5 text-center border border-white/10"
                    >
                      <div className="text-[10px] font-bold text-slate-400 truncate">{c.ponto}</div>
                      <div className="text-[11px] font-extrabold text-white tabular-nums">{c.hora}</div>
                      <div className="text-xs font-extrabold text-amber-400 tabular-nums">{c.temperaturaC}°C</div>
                      <div className="text-[10px] font-semibold text-slate-300 truncate tabular-nums">
                        {c.chuvaMm > 0 ? `🌧️${c.chuvaMm}mm` : `💨${c.ventoKmh}km`}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {decisaoIA.alertas_ativos?.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {decisaoIA.alertas_ativos.map((alerta, idx) => (
                    <span
                      key={idx}
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${
                        alerta.toLowerCase().includes('ponto')
                          ? 'bg-rose-500/20 text-rose-200 border-rose-500/40'
                          : 'bg-amber-500/15 text-amber-200 border-amber-500/35'
                      }`}
                    >
                      ⚠️ {alerta}
                    </span>
                  ))}
                </div>
              )}
            </>
          ) : null}
        </div>
      )}

      {rotaSelecionada && (
        <div className="space-y-2.5 pt-2 border-t border-white/10">
          {precisaReabastecer && (
            <div className="bg-amber-950/80 border border-amber-400/70 rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold text-amber-200">
              ⛽ Rota ({rotaSelecionada.distanciaKm} km) próxima da reserva ({autonomiaRestanteKm} km). Usa "Gasolina na Rota" no cockpit.
            </div>
          )}

          {/* Bloco de Telemetria da Rota Selecionada */}
          <div className="bg-[#101624] border border-white/10 rounded-2xl p-2.5 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-baseline gap-2 flex-wrap tabular-nums">
                  <span className="text-2xl font-black tracking-tight text-white">
                    {formatarDuracaoHorasMin(rotaSelecionada.tempoEstimadoMin)}
                  </span>
                  <span className="text-xs font-extrabold text-slate-300 bg-white/10 px-2 py-0.5 rounded-md">
                    {rotaSelecionada.distanciaKm} km
                  </span>
                  {etaFormatada && (
                    <span className="text-xs font-extrabold text-emerald-400">
                      • Chegada {etaFormatada}
                    </span>
                  )}
                </div>
                <div className="text-xs font-medium text-slate-400 truncate mt-0.5">
                  {rotaSelecionada.resumo}
                </div>
              </div>
            </div>

            {/* Badges horizontais de telemetria e segurança */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/5 tabular-nums">
              {typeof rotaSelecionada.indiceSinuosidade === 'number' && (
                <span className="bg-sky-500/15 border border-sky-400/40 text-sky-200 text-[10px] font-extrabold px-2 py-0.5 rounded-md">
                  🏍️ Curvas {rotaSelecionada.indiceSinuosidade}%
                </span>
              )}
              {qtdRadares > 0 && (
                <span className="bg-amber-500/15 border border-amber-400/40 text-amber-200 text-[10px] font-extrabold px-2 py-0.5 rounded-md">
                  📷 {qtdRadares} Radar{qtdRadares > 1 ? 'es' : ''}
                </span>
              )}
              {(qtdIncidentes > 0 || atrasoTransito > 0) && (
                <span className="bg-orange-500/20 border border-orange-400/40 text-orange-200 text-[10px] font-extrabold px-2 py-0.5 rounded-md">
                  🚧 {qtdIncidentes > 0 ? `${qtdIncidentes} Incidente${qtdIncidentes > 1 ? 's' : ''}` : 'Trânsito'}{atrasoTransito > 0 ? ` (+${atrasoTransito}m)` : ''}
                </span>
              )}
              {qtdPontosNegros > 0 && (
                <span className="bg-rose-500/20 border border-rose-400/40 text-rose-200 text-[10px] font-extrabold px-2 py-0.5 rounded-md">
                  ⚠️ {qtdPontosNegros} P. Negro{qtdPontosNegros > 1 ? 's' : ''}
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-12 gap-2">
            <button
              onClick={onOuvirResumoIA}
              className="col-span-4 bg-[#141c2e] hover:bg-[#1b263e] text-amber-300 font-extrabold text-xs sm:text-sm px-2 py-3 rounded-xl border border-white/15 transition-all min-h-[52px]"
            >
              🔊 Ouvir
            </button>
            <button
              onClick={onIniciarNavegacao}
              className="col-span-8 bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black text-sm sm:text-base px-4 py-3 rounded-xl shadow-[0_0_20px_rgba(16,185,129,0.28)] transition-all active:scale-95 min-h-[52px]"
            >
              Iniciar Cockpit v3
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
