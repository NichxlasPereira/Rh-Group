"use client";

import { useEffect, useState } from "react";
import { PORTAL_INTRO_COOKIE } from "@/lib/portalCookie";
/** Duração total (ms), igual ao fim da animação de saída em globals.css. */
const DURATION = 3000;
/** Quando a saída começa (ms): a animação de entrada da página roda a partir daqui. */
const LEAVE_AT = 2500;

/**
 * Abertura do Portal Group (uma vez por sessão do navegador): o logo da
 * CFF se desenha em traço, ganha cor com o "GROUP" e o ponto vermelho, desliza
 * para a esquerda enquanto "Portal Group" se revela ao lado, e a tela
 * some mostrando a página. Clique ou tecla pulam. Quem pede menos movimento no
 * sistema não vê a abertura (globals.css).
 */
export function PortalIntro() {
  const [show, setShow] = useState(true);
  // Saindo: a página por baixo (linhas da marca, textos subindo) começa a se animar.
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    // Cookie de sessão (some ao fechar o navegador): o servidor não manda a abertura de novo.
    document.cookie = `${PORTAL_INTRO_COOKIE}=1; path=/; SameSite=Lax`;
    const leave = setTimeout(() => setLeaving(true), LEAVE_AT + 400);
    const timer = setTimeout(() => setShow(false), DURATION + 400);
    const skip = () => setShow(false);
    window.addEventListener("keydown", skip);
    return () => {
      clearTimeout(leave);
      clearTimeout(timer);
      window.removeEventListener("keydown", skip);
    };
  }, []);

  if (!show) return null;
  return (
    <div
      className={`portal-intro ${leaving ? "portal-intro-leaving" : ""} fixed inset-0 z-[100] flex items-center justify-center bg-bg`}
      onClick={() => setShow(false)}
      // Presos à própria animação de saída (o relógio do CSS começa antes da hidratação);
      // os tempos acima ficam só de reserva.
      onAnimationStart={(e) => e.animationName === "portal-intro-out" && setLeaving(true)}
      onAnimationEnd={(e) => e.animationName === "portal-intro-out" && setShow(false)}
      aria-hidden="true"
    >
      <div className="portal-intro-row flex items-center gap-4 text-ink sm:gap-7">
        <svg viewBox="0 0 292 142" className="portal-intro-logo h-[54px] w-auto shrink-0 sm:h-[112px]">
          <g fill="none" stroke="currentColor" strokeWidth="9" strokeLinejoin="round">
            <path pathLength={1} className="portal-intro-line" d="M94 137.5H40.5Q4.5 137.5 4.5 101.5V40.5Q4.5 4.5 40.5 4.5H287.5" />
            <path pathLength={1} className="portal-intro-line [animation-delay:450ms]" d="M126 137.5V66.5H199" />
            <path pathLength={1} className="portal-intro-line [animation-delay:600ms]" d="M211 137.5V66.5H287.5" />
          </g>
          <text
            x="286"
            y="38"
            textAnchor="end"
            fill="currentColor"
            className="portal-intro-group"
            fontFamily="var(--font-barlow), 'Segoe UI', sans-serif"
            fontSize="17"
            fontWeight="500"
            letterSpacing="1.5"
          >
            GROUP
          </text>
          <circle cx="268" cy="126" r="8.5" fill="var(--brand)" className="portal-intro-dot" />
        </svg>
        <div className="portal-intro-name flex w-[128px] flex-col leading-none sm:w-[254px]">
          <span className="font-display text-[33px] font-bold uppercase tracking-[0.04em] sm:text-[66px]">Portal</span>
          {/* "GROUP" espaçado na largura de "PORTAL", como o nome embaixo de uma marca. */}
          <span className="mt-1.5 flex justify-between text-[15px] font-semibold uppercase text-muted sm:mt-2 sm:text-[27px]">
            {"GROUP".split("").map((letter, i) => (
              <span key={i}>{letter}</span>
            ))}
          </span>
        </div>
      </div>
    </div>
  );
}
