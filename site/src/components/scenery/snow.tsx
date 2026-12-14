"use client";
import { useEffect, useRef } from "react";
export function Snow({ still = false }: { still?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = ref.current!;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    function move() {
      element.style.setProperty(
        "--shift",
        still || media.matches ? "0px" : window.scrollY * 0.09 + "px",
      );
    }
    function update() {
      element.classList.toggle(
        "paused",
        still ||
          document.hidden ||
          !element.getBoundingClientRect().bottom ||
          element.getBoundingClientRect().bottom < 0,
      );
      move();
    }
    const observer = new IntersectionObserver(([entry]) => {
      element.classList.toggle(
        "paused",
        still || !entry.isIntersecting || document.hidden,
      );
    });
    observer.observe(element);
    window.addEventListener("scroll", move, { passive: true });
    document.addEventListener("visibilitychange", update);
    media.addEventListener("change", update);
    update();
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", move);
      document.removeEventListener("visibilitychange", update);
      media.removeEventListener("change", update);
    };
  }, [still]);
  return (
    <div
      aria-hidden="true"
      className={"snow " + (still ? "paused" : "")}
      ref={ref}
    >
      <svg viewBox="0 0 600 490" fill="none">
        <defs>
          <pattern
            id="graph"
            patternUnits="userSpaceOnUse"
            width="32"
            height="32"
          >
            <path d="M32 0H0V32" stroke="currentColor" opacity=".23" />
            <path d="M3 0H0V3" stroke="currentColor" />
          </pattern>
          <pattern
            id="array"
            patternUnits="userSpaceOnUse"
            width="32"
            height="32"
          >
            <rect x="2" y="2" width="28" height="28" fill="#b34815" />
            <path d="M3 29V3H29" stroke="#ffbb77" strokeWidth="2" />
            <rect x="8" y="8" width="16" height="16" fill="#e77935" />
            <path d="M10 22V10H22" stroke="#f8a963" />
          </pattern>
        </defs>
        <g transform="matrix(.92 .48 -.92 .48 300 24)">
          <rect
            x="-270"
            y="-270"
            width="1000"
            height="1000"
            fill="url(#graph)"
          />
          {[0, 90, 180, 270].map((a) => (
            <g key={a} transform={"rotate(" + a + " 224 224)"}>
              {Array.from({ length: 13 }, (_, i) => (
                <g key={i} transform={"translate(" + (104 + i * 20) + " 0)"}>
                  <path
                    d={
                      "M0 60V" +
                      (10 - i * 3) +
                      "l" +
                      (i < 6 ? "-" : "") +
                      "32 -32v-48"
                    }
                    stroke="currentColor"
                    opacity=".5"
                    strokeWidth="1.4"
                  />
                  <circle
                    cx={i < 6 ? -32 : 32}
                    cy={-70 - i * 3}
                    r="4"
                    stroke="currentColor"
                  />
                </g>
              ))}
            </g>
          ))}
          <path
            d="M48 400L48 425H425V48H400Z"
            fill="#182020"
            transform="translate(-25 0)"
          />
          <path d="M48 400V440H400L400 400Z" fill="#374642" />
          <path d="M400 48H440V400L400 440Z" fill="#202b29" />
          <rect
            x="44"
            y="44"
            width="360"
            height="360"
            rx="10"
            fill="#42534f"
            stroke="#162422"
            strokeWidth="3"
          />
          <rect
            x="58"
            y="58"
            width="332"
            height="332"
            stroke="#a1b1a7"
            strokeWidth="2"
          />
          {[0, 90, 180, 270].map((a) => (
            <g key={a} transform={"rotate(" + a + " 224 224)"}>
              {Array.from({ length: 26 }, (_, i) => (
                <path
                  key={i}
                  d={"M" + (74 + i * 12) + " 48v18"}
                  stroke="#efba76"
                  strokeWidth="6"
                />
              ))}
            </g>
          ))}
          <rect
            x="82"
            y="82"
            width="284"
            height="284"
            fill="#202a28"
            stroke="#d7dfd9"
            strokeWidth="4"
          />
          <rect x="96" y="96" width="256" height="256" fill="url(#array)" />
          {Array.from({ length: 64 }, (_, i) => (
            <rect
              key={i}
              className="pe"
              x={98 + (i % 8) * 32}
              y={98 + Math.floor(i / 8) * 32}
              width="28"
              height="28"
              style={
                { "--d": (i % 8) + Math.floor(i / 8) } as React.CSSProperties
              }
            />
          ))}
          {Array.from({ length: 8 }, (_, i) => (
            <g key={i} style={{ "--d": i } as React.CSSProperties}>
              <circle className="packet west" cx="96" cy={112 + i * 32} r="5" />
              <circle
                className="packet north"
                cx={112 + i * 32}
                cy="96"
                r="5"
              />
            </g>
          ))}
        </g>
      </svg>
    </div>
  );
}
