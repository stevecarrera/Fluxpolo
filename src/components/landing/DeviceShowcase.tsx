import { useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import fluxLogoBlack from "@/assets/flux-logo-black.png";

type Device = "ipad" | "iphone";

type Tile = {
  cap: string;
  name: string;
  note: string;
  goalie?: boolean;
  state?: "warn" | "out";
};

const TILES: Tile[] = [
  { cap: "#1", name: "Reyes", note: "GK", goalie: true },
  { cap: "#2", name: "Alvarez", note: "3 goals" },
  { cap: "#3", name: "Chen", note: "1 goal", state: "warn" },
  { cap: "#4", name: "Okafor", note: "2 goals" },
  { cap: "#5", name: "Petrov", note: "0 goals", state: "out" },
  { cap: "#6", name: "Nguyen", note: "1 goal" },
  { cap: "#7", name: "Silva", note: "1 goal" },
  { cap: "#8", name: "Brooks", note: "0 goals" },
  { cap: "#9", name: "Haddad", note: "0 goals" },
  { cap: "#10", name: "Moreau", note: "0 goals" },
  { cap: "#11", name: "Kim", note: "0 goals" },
  { cap: "#12", name: "Diaz", note: "0 goals" },
  { cap: "#13", name: "Walsh", note: "GK", goalie: true },
];

type LogEvent = { time: string; who: string; what: string; score: string; opp?: boolean };

const LOG: LogEvent[] = [
  { time: "2:14", who: "#2 Alvarez", what: "Goal \u00b7 6 on 5", score: "8-6" },
  { time: "3:02", who: "Opponent", what: "Goal", score: "7-6", opp: true },
  { time: "3:40", who: "#5 Petrov", what: "Exclusion", score: "" },
  { time: "4:11", who: "#4 Okafor", what: "Goal", score: "7-5" },
  { time: "4:48", who: "Opponent", what: "Goal \u00b7 5 meter", score: "6-5", opp: true },
  { time: "5:26", who: "#3 Chen", what: "Steal", score: "" },
  { time: "6:05", who: "#7 Silva", what: "Goal", score: "6-4" },
  { time: "6:33", who: "Opponent", what: "Exclusion", score: "", opp: true },
  { time: "7:10", who: "#1 Reyes", what: "Save", score: "" },
];

const SWIPE_THRESHOLD = 40;
const IPAD_SCREEN_WIDTH = 554;

function initialDevice(): Device {
  if (typeof window === "undefined") return "ipad";
  const q = new URLSearchParams(window.location.search).get("device");
  return q === "iphone" || window.location.hash === "#iphone" ? "iphone" : "ipad";
}

function StatusIcons({ compact = false }: { compact?: boolean }) {
  return (
    <span className="icons">
      <svg width={compact ? 13 : 15} height={compact ? 9 : 10} viewBox="0 0 15 10">
        <rect x="0" y="6" width="3" height="4" rx=".6" fill="#111" />
        <rect x="4" y="4" width="3" height="6" rx=".6" fill="#111" />
        <rect x="8" y="2" width="3" height="8" rx=".6" fill="#111" />
        <rect x="12" y="0" width="3" height="10" rx=".6" fill="#111" />
      </svg>
      <svg width={compact ? 12 : 14} height={compact ? 9 : 10} viewBox="0 0 14 10">
        <path d="M7 9.2 1 3.6a8.6 8.6 0 0 1 12 0L7 9.2z" fill="#111" />
      </svg>
      <svg width={compact ? 19 : 22} height={compact ? 9 : 10} viewBox="0 0 22 10">
        <rect x=".5" y=".5" width="18" height="9" rx="2.5" fill="none" stroke="#111" strokeOpacity=".5" />
        <rect x="2" y="2" width="13" height="6" rx="1.3" fill="#111" />
        <rect x="19.5" y="3.3" width="1.6" height="3.4" rx=".8" fill="#111" fillOpacity=".5" />
      </svg>
    </span>
  );
}

function Tiles() {
  return (
    <div className="tiles">
      {TILES.map((t) => (
        <div key={t.cap} className={`tile${t.state ? ` ${t.state}` : ""}`}>
          {t.state === "warn" && <span className="badge y">{"\u26A0"} 2</span>}
          {t.state === "out" && <span className="badge r">3 FOULS</span>}
          <div className="c">{t.cap}</div>
          <div className="n">{t.name}</div>
          <div className={t.goalie ? "gk" : "g"}>{t.note}</div>
        </div>
      ))}
    </div>
  );
}

function GameSelect() {
  return (
    <div className="sel">
      <span className="lb">L</span>
      <span className="d">Dec 19</span>
      <span>vs Opponent</span>
      <span className="car">{"\u25BE"}</span>
    </div>
  );
}

function ModeToggle() {
  return (
    <div className="seg">
      <span className="on">Quick</span>
      <span>Detailed</span>
    </div>
  );
}

function ScoreBox() {
  return (
    <div className="score">
      <div className="qs">
        Q1: 3-2 {"\u00b7"} Q2: 3-1
        <br />
        Q3: 2-3
      </div>
      <div className="big">
        <span className="q">Q3</span>
        <span className="n">8-6</span>
      </div>
    </div>
  );
}

function SituationCards() {
  return (
    <>
      <div className="sc">
        <div className="l">6 on 5 Offense</div>
        <div className="v">3/4</div>
        <div className="p">75% conversion</div>
      </div>
      <div className="sc">
        <div className="l">5 on 6 Defense</div>
        <div className="v">4/5</div>
        <div className="p">80% stops</div>
      </div>
    </>
  );
}

export default function DeviceShowcase() {
  const [device, setDevice] = useState<Device>(initialDevice);
  const startX = useRef<number | null>(null);
  const ctlRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(1);

  // The iPad screen is drawn at a fixed 554px design width, sized for Apple
  // system fonts. Where the fallback font is wider, the controls row needs
  // more room, so widen the drawing and scale it back down to the same
  // screen instead of letting the Game Log get cut off.
  useLayoutEffect(() => {
    let cancelled = false;
    const measure = () => {
      const ctl = ctlRef.current;
      const inner = innerRef.current;
      if (!ctl || !inner || cancelled) return;
      const overflow = ctl.scrollWidth - ctl.clientWidth;
      if (overflow <= 1) return;
      const needed = inner.clientWidth + overflow;
      setFit((prev) => Math.min(prev, IPAD_SCREEN_WIDTH / needed));
    };
    measure();
    const fonts = document.fonts;
    fonts?.ready.then(measure);
    fonts?.addEventListener?.("loadingdone", measure);
    return () => {
      cancelled = true;
      fonts?.removeEventListener?.("loadingdone", measure);
    };
  }, [fit]);

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    startX.current = e.clientX;
  };
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (startX.current === null) return;
    const dx = e.clientX - startX.current;
    startX.current = null;
    if (Math.abs(dx) < SWIPE_THRESHOLD) return;
    setDevice(dx < 0 ? "iphone" : "ipad");
  };
  const onPointerCancel = () => {
    startX.current = null;
  };

  const isPad = device === "ipad";

  return (
    <div className="hero-visual" data-device={device} id="preview">
      <div className="gridbg" />
      <div className="frame" />
      <div className="vlabel left mono">
        {isPad ? "Fig. 01 / Live scoring on iPad" : "Fig. 02 / Live scoring on iPhone"}
      </div>
      <div className="vlabel right mono">
        <span className="dot" />
        Quick Mode on
      </div>

      <div
        className="stage"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
      >
        <div className="slide ipad-slide" aria-hidden={!isPad}>
          <div className="ipad">
            <div className="cam" />
            <div className="screen">
              <div className="ipad-inner" ref={innerRef} style={{ "--fp-fit": fit } as CSSProperties}>
                <div className="sbar">
                  <span>4:32 &nbsp; Sat Dec 19</span>
                  <StatusIcons compact />
                </div>
                <div className="top">
                  <img src={fluxLogoBlack} alt="FLUX" draggable={false} />
                  <span className="team">
                    Marin <span style={{ color: "#999" }}>{"\u25BE"}</span>
                  </span>
                  <span className="sync">
                    <i />
                    Synced
                  </span>
                  <span className="spacer" />
                  <div className="btns">
                    <span className="chip blue">{"\u2713"} Complete Game</span>
                    <span className="chip">+ New Game</span>
                    <span className="chip">{"\u2197"}</span>
                    <span className="chip">Settings</span>
                  </div>
                </div>
                <div className="body">
                  <div className="main">
                    <div className="ctl" ref={ctlRef}>
                      <GameSelect />
                      <div className="moderow">
                        <ModeToggle />
                        <span className="hint" style={{ marginLeft: 8 }}>
                          One tap per stat
                        </span>
                      </div>
                    </div>
                    <div className="stats">
                      <ScoreBox />
                      <SituationCards />
                    </div>
                    <div className="track">
                      <span className="lbl">
                        <i />
                        TRACKING: Q3
                      </span>
                      <span className="mini">
                        <span>View All Quarters</span>
                        <span className="pri">End Quarter {"\u203A"}</span>
                      </span>
                    </div>
                    <Tiles />
                  </div>
                  <div className="log">
                    <h4>
                      Game Log <span>Q3</span>
                    </h4>
                    {LOG.map((ev) => (
                      <div key={ev.time} className={`ev${ev.opp ? " opp" : ""}`}>
                        <span className="t">{ev.time}</span>
                        <span className="w">
                          {ev.who}
                          <small>{ev.what}</small>
                        </span>
                        <span className="s">{ev.score}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="homebar pad" />
              </div>
            </div>
          </div>
        </div>

        <div className="slide phone-slide" aria-hidden={isPad}>
          <div className="phone">
            <div className="screen">
              <div className="phone-inner">
                <div className="island" />
                <div className="statusbar">
                  <span>4:32</span>
                  <StatusIcons />
                </div>
                <div className="app">
                  <div className="approw">
                    <img className="applogo" src={fluxLogoBlack} alt="FLUX" draggable={false} />
                    <div className="btns">
                      <span className="chip blue">{"\u2713"} Complete</span>
                      <span className="chip">+ New</span>
                      <span className="chip">{"\u2197"}</span>
                    </div>
                  </div>
                  <div className="teamrow">
                    <span className="t">
                      Marin <span style={{ color: "#999" }}>{"\u25BE"}</span>
                    </span>
                    <span className="sync">
                      <i />
                      Synced
                    </span>
                  </div>
                  <GameSelect />
                  <div className="moderow">
                    <ModeToggle />
                    <span className="hint">One tap per stat</span>
                  </div>
                  <ScoreBox />
                  <div className="cards">
                    <SituationCards />
                  </div>
                  <div className="track">
                    <i />
                    TRACKING: Q3
                  </div>
                  <Tiles />
                </div>
                <div className="homebar" />
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="switcher">
        <div className="dots" role="tablist" aria-label="Preview device">
          <button
            type="button"
            className={isPad ? "on" : undefined}
            aria-label="Show iPad view"
            onClick={() => setDevice("ipad")}
          />
          <button
            type="button"
            className={!isPad ? "on" : undefined}
            aria-label="Show iPhone view"
            onClick={() => setDevice("iphone")}
          />
        </div>
        <div className="devseg">
          <button
            type="button"
            className={isPad ? "on" : undefined}
            aria-pressed={isPad}
            onClick={() => setDevice("ipad")}
          >
            <svg width="15" height="11" viewBox="0 0 15 11">
              <rect x=".7" y=".7" width="13.6" height="9.6" rx="1.8" fill="none" stroke="currentColor" strokeWidth="1.3" />
            </svg>
            iPad
          </button>
          <button
            type="button"
            className={!isPad ? "on" : undefined}
            aria-pressed={!isPad}
            onClick={() => setDevice("iphone")}
          >
            <svg width="9" height="13" viewBox="0 0 9 13">
              <rect x=".7" y=".7" width="7.6" height="11.6" rx="1.8" fill="none" stroke="currentColor" strokeWidth="1.3" />
            </svg>
            iPhone
          </button>
        </div>
      </div>
    </div>
  );
}
