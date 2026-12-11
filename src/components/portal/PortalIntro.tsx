"use client";

import { useEffect, useState } from "react";
import { PORTAL_INTRO_COOKIE } from "@/lib/portalCookie";
/** Duração total (ms), igual ao fim da animação de saída em globals.css. */
const DURATION = 4350;
/** Quando a saída começa (ms): a animação de entrada da página roda a partir daqui. */
const LEAVE_AT = 3850;

/**
 * Abertura do Portal Group (uma vez por sessão do navegador), montada no estúdio do
 * letreiro: a tela começa toda vermelha e encolhe até virar o ponto do logo; o logo da
 * CFF se desenha em traço fino em volta do ponto, o "GROUP" aparece, o conjunto desliza
 * para a esquerda enquanto "PORTAL" se revela ao lado, e a tela some mostrando a página.
 * Clique ou tecla pulam. Quem pede menos movimento no sistema não vê a abertura
 * (globals.css). `nameClass` traz a Barlow fina (200) carregada no layout do portal.
 */
export function PortalIntro({ nameClass = "" }: { nameClass?: string }) {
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
      className={`portal-intro ${leaving ? "portal-intro-leaving" : ""} fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-bg`}
      onClick={() => setShow(false)}
      // Presos à própria animação de saída (o relógio do CSS começa antes da hidratação);
      // os tempos acima ficam só de reserva.
      onAnimationStart={(e) => e.animationName === "portal-intro-out" && setLeaving(true)}
      onAnimationEnd={(e) => e.animationName === "portal-intro-out" && setShow(false)}
      aria-hidden="true"
    >
      <div className="portal-intro-row flex items-center gap-3 text-ink sm:gap-[25px]">
        <svg viewBox="0 0 292 142" className="portal-intro-logo h-[54px] w-auto shrink-0 sm:h-[112px]">
          <g fill="none" stroke="currentColor" strokeWidth="6" strokeLinejoin="round">
            <path pathLength={1} className="portal-intro-line" d="M94 137.5H40.5Q4.5 137.5 4.5 101.5V40.5Q4.5 4.5 40.5 4.5H287.5" />
            <path pathLength={1} className="portal-intro-line [animation-delay:1.8s]" d="M126 137.5V66.5H199" />
            <path pathLength={1} className="portal-intro-line [animation-delay:1.95s]" d="M211 137.5V66.5H287.5" />
          </g>
          <text
            x="286"
            y="38"
            textAnchor="end"
            className="portal-intro-group portal-intro-gray"
            fill="currentColor"
            fontFamily="var(--font-barlow), 'Segoe UI', sans-serif"
            fontSize="17"
            fontWeight="500"
            letterSpacing="1.5"
          >
            GROUP
          </text>
          {/* O ponto já está no lugar: a tela vermelha encolhe exatamente até ele. */}
          <circle cx="268" cy="126" r="8.5" fill="var(--brand)" />
        </svg>
        <span
          className={`portal-intro-name portal-intro-gray text-[29px] font-extralight uppercase leading-none tracking-[0.12em] sm:text-[60px] ${nameClass}`}
        >
          Portal
        </span>
      </div>
      {/* Tela vermelha da abertura: um círculo do tamanho da tela que encolhe até o ponto. */}
      <div className="portal-intro-open absolute inset-0 bg-brand" />
    </div>
  );
}
