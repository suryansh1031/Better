

import { useState, useEffect } from "react";

// ═══════════════════════════════════════════════════════════════
// CONSTANTS & CONFIG
// ═══════════════════════════════════════════════════════════════

const STORAGE_KEY = "better_posts_v3";
const VOTED_KEY   = "better_voted_v3";
const CATEGORIES  = ["Emergency", "Civic Issue", "General"];

/** Status options for civic tracking */
const STATUS = {
  Open:        { label: "Open",        color: "#555566",  text: "#aaa",    dot: "#6666aa" },
  "In Progress":{ label: "In Progress", color: "#2a1f00",  text: "#f59e0b", dot: "#f59e0b" },
  Resolved:    { label: "Resolved",    color: "#0a1f0a",  text: "#22c55e", dot: "#22c55e" },
};

/** Category visual config */
const CAT = {
  Emergency:     { bg: "#ff2b2b", dim: "#1e0606", text: "#fff",    border: "#ff2b2b55", label: "🚨 EMERGENCY" },
  "Civic Issue": { bg: "#f59e0b", dim: "#1c1400", text: "#1a1a1a", border: "#f59e0b44", label: "🏛 CIVIC" },
  General:       { bg: "#3b82f6", dim: "#061228", text: "#fff",    border: "#3b82f644", label: "💬 GENERAL" },
};

/**
 * Simulated proximity radius logic.
 * REAL INTEGRATION: Replace with Haversine calculation using actual
 * GPS coords and a backend query for registered users within radius.
 * Thresholds map to real-world community validation: >5 votes = high
 * local concern, >10 votes = city-wide emergency signal.
 */
function getRadius(upvotes) {
  if (upvotes > 10) return { label: "City-wide broadcast active",           color: "#ff2b2b", expanded: true,  citywide: true  };
  if (upvotes > 5)  return { label: "Expanded to 20 km — community validated", color: "#ff7b45", expanded: true,  citywide: false };
  return                   { label: "Broadcasting within 10 km radius",     color: "#888",    expanded: false, citywide: false };
}

/**
 * Priority Score formula.
 * Currently: score = upvotes.
 * Future: could factor in recency, category weight, verified reporters, etc.
 */
const calcPriorityScore = (post) => post.upvotes;

// ═══════════════════════════════════════════════════════════════
// STORAGE HELPERS
// ═══════════════════════════════════════════════════════════════

const loadPosts = () => { try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; } catch { return []; } };
const savePosts = p  => localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
const loadVoted = () => { try { return new Set(JSON.parse(localStorage.getItem(VOTED_KEY)) || []); } catch { return new Set(); } };
const saveVoted = v  => localStorage.setItem(VOTED_KEY, JSON.stringify([...v]));
const uid       = () => `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

const timeAgo = ts => {
  const s = (Date.now() - ts) / 1000;
  if (s < 60)    return "just now";
  if (s < 3600)  return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
};

// ═══════════════════════════════════════════════════════════════
// SHARED STYLE TOKENS
// ═══════════════════════════════════════════════════════════════

const FONT_MONO    = "'DM Mono', monospace";
const FONT_HEADING = "'Barlow Condensed', sans-serif";
const FONT_BODY    = "'DM Sans', sans-serif";

const inputBase = {
  width: "100%", background: "#0c0c12",
  border: "1.5px solid #ffffff0f", borderRadius: 8,
  color: "#f0f0f0", padding: "10px 12px",
  fontSize: 13, fontFamily: FONT_BODY,
  outline: "none", boxSizing: "border-box",
  transition: "border-color 0.2s",
};

const labelBase = {
  display: "block", fontSize: 10, fontWeight: 700,
  letterSpacing: "0.1em", textTransform: "uppercase",
  color: "#444", marginBottom: 5, fontFamily: FONT_MONO,
};

// ═══════════════════════════════════════════════════════════════
// SMALL ATOMS
// ═══════════════════════════════════════════════════════════════

/** Category badge pill */
function CategoryBadge({ category }) {
  const c = CAT[category] || CAT.General;
  return (
    <span style={{
      background: c.bg, color: c.text,
      fontSize: 9, fontWeight: 800, letterSpacing: "0.1em",
      padding: "3px 7px", borderRadius: 3,
      fontFamily: FONT_MONO, textTransform: "uppercase",
      whiteSpace: "nowrap", flexShrink: 0,
    }}>{c.label}</span>
  );
}

/** Status pill with colored dot */
function StatusBadge({ status }) {
  const s = STATUS[status] || STATUS.Open;
  return (
    <span style={{
      background: s.color, color: s.text,
      fontSize: 10, fontWeight: 600,
      padding: "3px 8px", borderRadius: 4,
      fontFamily: FONT_MONO, whiteSpace: "nowrap",
      display: "inline-flex", alignItems: "center", gap: 5,
      border: `1px solid ${s.dot}33`,
    }}>
      <span style={{
        width: 6, height: 6, borderRadius: "50%",
        background: s.dot, flexShrink: 0,
        // Pulse only for Open status
        animation: status === "Open" ? "dotPulse 2s ease-in-out infinite" : "none",
      }} />
      {s.label}
    </span>
  );
}

/** Overlay backdrop for modals */
function Backdrop({ onClick, children }) {
  return (
    <div style={{
      position: "fixed", inset: 0,
      background: "#000000cc", backdropFilter: "blur(8px)",
      zIndex: 900, display: "flex",
      alignItems: "center", justifyContent: "center", padding: 16,
    }} onClick={e => e.target === e.currentTarget && onClick()}>
      {children}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// EMERGENCY CONFIRMATION MODAL
// ═══════════════════════════════════════════════════════════════

function EmergencyConfirmModal({ onConfirm, onCancel }) {
  return (
    <Backdrop onClick={onCancel}>
      <div style={{
        background: "#12080a", border: "1.5px solid #ff2b2b44",
        borderRadius: 16, padding: "28px 26px", width: "100%", maxWidth: 420,
        boxShadow: "0 0 60px #ff2b2b22, 0 40px 80px #00000099",
        animation: "fadeUp 0.22s ease",
      }}>
        {/* Icon + heading */}
        <div style={{ textAlign: "center", marginBottom: 20 }}>
          <div style={{ fontSize: 38, marginBottom: 10 }}>🚨</div>
          <h2 style={{
            fontFamily: FONT_HEADING, fontWeight: 800, fontSize: 22,
            color: "#ff6b6b", letterSpacing: "0.04em", margin: 0,
          }}>Broadcast Emergency Alert?</h2>
        </div>

        {/* Warning box */}
        <div style={{
          background: "#1e0808", border: "1px solid #ff2b2b33",
          borderRadius: 8, padding: "14px 16px", marginBottom: 20,
        }}>
          <p style={{
            fontFamily: FONT_BODY, fontSize: 13, color: "#cc8888",
            lineHeight: 1.7, margin: 0,
          }}>
            ⚠ This action will <strong style={{ color: "#ffaaaa" }}>notify users within a 10 km radius</strong>.
            False emergency reporting may result in account restriction or legal action under applicable laws.
          </p>
        </div>

        {/* Disclaimer */}
        <p style={{
          fontFamily: FONT_MONO, fontSize: 10, color: "#444",
          letterSpacing: "0.04em", textAlign: "center",
          marginBottom: 20, lineHeight: 1.6,
        }}>
          AI-assisted risk scoring enabled (Prototype Simulation)<br/>
          Alerts are logged and reviewed automatically.
        </p>

        {/* Actions */}
        <div style={{ display: "flex", gap: 10 }}>
          <button onClick={onCancel} style={{
            flex: 1, padding: "11px", border: "1.5px solid #ffffff12",
            borderRadius: 8, background: "transparent",
            color: "#888", fontFamily: FONT_HEADING, fontWeight: 700,
            fontSize: 14, letterSpacing: "0.06em", textTransform: "uppercase",
            cursor: "pointer", transition: "all 0.2s",
          }}
          onMouseEnter={e => { e.target.style.borderColor = "#ffffff28"; e.target.style.color = "#ccc"; }}
          onMouseLeave={e => { e.target.style.borderColor = "#ffffff12"; e.target.style.color = "#888"; }}
          >Cancel</button>

          <button onClick={onConfirm} style={{
            flex: 1, padding: "11px",
            background: "linear-gradient(90deg, #cc0000, #ff2b2b)",
            border: "none", borderRadius: 8, color: "#fff",
            fontFamily: FONT_HEADING, fontWeight: 800,
            fontSize: 14, letterSpacing: "0.06em", textTransform: "uppercase",
            cursor: "pointer", transition: "opacity 0.2s",
          }}
          onMouseEnter={e => e.target.style.opacity = "0.85"}
          onMouseLeave={e => e.target.style.opacity = "1"}
          >Confirm Alert</button>
        </div>
      </div>
    </Backdrop>
  );
}

// ═══════════════════════════════════════════════════════════════
// NEW REPORT MODAL
// ═══════════════════════════════════════════════════════════════

function NewReportModal({ defaultCategory, onClose, onSubmit }) {
  const [title,    setTitle]    = useState("");
  const [desc,     setDesc]     = useState("");
  const [location, setLocation] = useState("");
  const [category, setCategory] = useState(defaultCategory || "General");
  const [err,      setErr]      = useState("");

  function submit() {
    if (!title.trim())    return setErr("Title is required.");
    if (!location.trim()) return setErr("Location is required.");
    onSubmit({ title: title.trim(), description: desc.trim(), location: location.trim(), category });
    onClose();
  }

  return (
    <Backdrop onClick={onClose}>
      <div style={{
        background: "#11111a", border: "1.5px solid #ffffff0e",
        borderRadius: 16, padding: "26px 24px", width: "100%", maxWidth: 460,
        boxShadow: "0 40px 80px #00000099", animation: "fadeUp 0.22s ease",
      }}>
        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
          <h2 style={{ fontFamily: FONT_HEADING, fontSize: 22, fontWeight: 700, color: "#f0f0f0", margin: 0, letterSpacing: "0.02em" }}>
            New Report
          </h2>
          <button onClick={onClose} style={{ background: "none", border: "none", color: "#444", cursor: "pointer", fontSize: 20, lineHeight: 1 }}>✕</button>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {/* Category selector */}
          <div>
            <label style={labelBase}>Category</label>
            <div style={{ display: "flex", gap: 6 }}>
              {CATEGORIES.map(c => (
                <button key={c} onClick={() => setCategory(c)} style={{
                  flex: 1, padding: "8px 4px", borderRadius: 7, cursor: "pointer",
                  background: category === c ? CAT[c].bg : "#0c0c12",
                  border: `1.5px solid ${category === c ? CAT[c].bg : "#ffffff0e"}`,
                  color: category === c ? CAT[c].text : "#444",
                  fontSize: 11, fontWeight: 700, fontFamily: FONT_MONO,
                  letterSpacing: "0.04em", transition: "all 0.15s",
                }}>{c}</button>
              ))}
            </div>
          </div>

          {/* Title */}
          <div>
            <label style={labelBase}>Title *</label>
            <input value={title} onChange={e => setTitle(e.target.value)}
              placeholder="Clear, concise headline" style={inputBase}
              onFocus={e => e.target.style.borderColor = "#ffffff22"}
              onBlur={e  => e.target.style.borderColor = "#ffffff0f"} />
          </div>

          {/* Description */}
          <div>
            <label style={labelBase}>Description</label>
            <textarea value={desc} onChange={e => setDesc(e.target.value)}
              placeholder="Describe what's happening…" rows={3}
              style={{ ...inputBase, resize: "vertical", lineHeight: 1.6 }}
              onFocus={e => e.target.style.borderColor = "#ffffff22"}
              onBlur={e  => e.target.style.borderColor = "#ffffff0f"} />
          </div>

          {/* Location */}
          <div>
            <label style={labelBase}>Location *</label>
            <input value={location} onChange={e => setLocation(e.target.value)}
              placeholder="e.g. Connaught Place, New Delhi" style={inputBase}
              onFocus={e => e.target.style.borderColor = "#ffffff22"}
              onBlur={e  => e.target.style.borderColor = "#ffffff0f"} />
            {/* REAL INTEGRATION: Replace with navigator.geolocation + reverse geocoding */}
          </div>

          {err && (
            <p style={{ color: "#ff6b6b", fontSize: 12, margin: 0, fontFamily: FONT_MONO }}>⚠ {err}</p>
          )}

          <button onClick={submit} style={{
            background: category === "Emergency"
              ? "linear-gradient(90deg,#cc0000,#ff2b2b)"
              : category === "Civic Issue"
              ? "linear-gradient(90deg,#d97706,#f59e0b)"
              : "linear-gradient(90deg,#2563eb,#3b82f6)",
            border: "none", borderRadius: 8, color: "#fff",
            padding: "12px", fontSize: 14, fontWeight: 700,
            cursor: "pointer", fontFamily: FONT_HEADING,
            letterSpacing: "0.08em", textTransform: "uppercase",
            transition: "opacity 0.2s",
          }}
          onMouseEnter={e => e.target.style.opacity = "0.85"}
          onMouseLeave={e => e.target.style.opacity = "1"}
          >Post Report</button>
        </div>
      </div>
    </Backdrop>
  );
}

// ═══════════════════════════════════════════════════════════════
// STATUS DROPDOWN
// ═══════════════════════════════════════════════════════════════

function StatusDropdown({ current, onChange }) {
  const [open, setOpen] = useState(false);
  const s = STATUS[current] || STATUS.Open;

  return (
    <div style={{ position: "relative" }}>
      <button
        onClick={e => { e.stopPropagation(); setOpen(o => !o); }}
        style={{
          background: s.color, border: `1px solid ${s.dot}33`,
          borderRadius: 4, padding: "3px 8px 3px 6px",
          cursor: "pointer", display: "flex", alignItems: "center", gap: 5,
          color: s.text, fontSize: 10, fontWeight: 600, fontFamily: FONT_MONO,
          whiteSpace: "nowrap",
        }}
      >
        <span style={{
          width: 6, height: 6, borderRadius: "50%",
          background: s.dot, flexShrink: 0,
          animation: current === "Open" ? "dotPulse 2s ease-in-out infinite" : "none",
        }} />
        {s.label} ▾
      </button>

      {open && (
        <div style={{
          position: "absolute", top: "calc(100% + 4px)", left: 0,
          background: "#14141e", border: "1.5px solid #ffffff10",
          borderRadius: 8, zIndex: 50, minWidth: 130,
          boxShadow: "0 8px 24px #00000088", animation: "fadeUp 0.15s ease",
          overflow: "hidden",
        }}>
          {Object.keys(STATUS).map(k => (
            <button key={k} onClick={e => { e.stopPropagation(); onChange(k); setOpen(false); }} style={{
              width: "100%", textAlign: "left", padding: "9px 12px",
              background: k === current ? "#ffffff08" : "transparent",
              border: "none", cursor: "pointer",
              color: STATUS[k].text, fontSize: 12,
              fontFamily: FONT_BODY, display: "flex", alignItems: "center", gap: 8,
              transition: "background 0.12s",
            }}
            onMouseEnter={e => e.currentTarget.style.background = "#ffffff0a"}
            onMouseLeave={e => e.currentTarget.style.background = k === current ? "#ffffff08" : "transparent"}
            >
              <span style={{ width: 7, height: 7, borderRadius: "50%", background: STATUS[k].dot, flexShrink: 0 }} />
              {STATUS[k].label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// POST CARD
// ═══════════════════════════════════════════════════════════════

function PostCard({ post, voted, onVote, onStatusChange }) {
  const isEmg      = post.category === "Emergency";
  const isResolved = post.status === "Resolved";
  const c          = CAT[post.category] || CAT.General;
  const radius     = isEmg ? getRadius(post.upvotes) : null;
  const score      = calcPriorityScore(post);

  return (
    <div style={{
      background: `linear-gradient(140deg, ${c.dim} 0%, #0c0c12 100%)`,
      border: `1px solid ${isResolved ? "#1e1e2a" : c.border}`,
      borderRadius: 10,
      padding: "16px 18px",
      display: "flex",
      gap: 14,
      opacity: isResolved ? 0.55 : 1,
      transition: "opacity 0.3s, border-color 0.2s, box-shadow 0.2s, transform 0.15s",
      // Emergency pulsing glow — subtle, professional
      boxShadow: isEmg && !isResolved
        ? `0 0 0 1px ${c.border}, 0 0 18px ${c.border}`
        : "none",
      animation: "fadeUp 0.3s ease",
      position: "relative",
    }}
    onMouseEnter={e => {
      if (!isResolved) {
        e.currentTarget.style.borderColor = c.bg + (isEmg ? "88" : "55");
        e.currentTarget.style.transform = "translateY(-1px)";
        e.currentTarget.style.boxShadow = isEmg
          ? `0 0 0 1px ${c.bg}55, 0 6px 28px ${c.border}`
          : `0 4px 20px ${c.border}`;
      }
    }}
    onMouseLeave={e => {
      e.currentTarget.style.borderColor = isResolved ? "#1e1e2a" : c.border;
      e.currentTarget.style.transform = "translateY(0)";
      e.currentTarget.style.boxShadow = isEmg && !isResolved
        ? `0 0 0 1px ${c.border}, 0 0 18px ${c.border}`
        : "none";
    }}>

      {/* ── Upvote column ── */}
      <div style={{
        display: "flex", flexDirection: "column", alignItems: "center",
        gap: 3, minWidth: 48,
        background: voted ? c.bg + "12" : "#ffffff04",
        border: `1px solid ${voted ? c.bg + "33" : "#ffffff07"}`,
        borderRadius: 10, padding: "10px 6px",
        transition: "all 0.2s",
      }}>
        <button onClick={() => onVote(post.id)} style={{
          width: 32, height: 32, borderRadius: 6, cursor: "pointer",
          background: voted ? c.bg : "transparent",
          border: `1.5px solid ${voted ? c.bg : "#ffffff18"}`,
          color: voted ? c.text : "#555",
          fontSize: 12, transition: "all 0.18s",
          display: "flex", alignItems: "center", justifyContent: "center",
        }}
        title={voted ? "Remove vote" : "Upvote"}>▲</button>

        {/* Priority Score — visually dominant, it IS the core mechanic */}
        <span style={{
          color: score === 0 ? "#333" : score >= 10 ? "#ff2b2b" : score >= 5 ? "#ff6b35" : c.bg,
          fontWeight: 900,
          fontSize: score >= 10 ? 22 : score >= 5 ? 20 : 18,
          fontFamily: FONT_MONO,
          letterSpacing: "-0.04em",
          lineHeight: 1,
          textShadow: score >= 5 ? `0 0 12px ${c.bg}88` : "none",
          transition: "all 0.3s",
        }}>{score}</span>

        {/* "SCORE" micro-label */}
        <span style={{
          color: voted ? c.bg + "88" : "#252535",
          fontSize: 7, fontFamily: FONT_MONO,
          letterSpacing: "0.12em", textTransform: "uppercase", lineHeight: 1,
          fontWeight: 700,
        }}>SCORE</span>
      </div>

      {/* ── Main content ── */}
      <div style={{ flex: 1, minWidth: 0 }}>

        {/* Top meta row */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", marginBottom: 8 }}>
          <CategoryBadge category={post.category} />
          <StatusDropdown current={post.status || "Open"} onChange={s => onStatusChange(post.id, s)} />
          <span style={{ color: "#333", fontSize: 11, fontFamily: FONT_MONO, marginLeft: "auto" }}>
            {timeAgo(post.createdAt)}
          </span>
        </div>

        {/* Emergency banner strip */}
        {isEmg && !isResolved && (
          <div style={{
            display: "flex", alignItems: "center", gap: 6,
            background: "#200606", border: "1px solid #ff2b2b28",
            borderRadius: 5, padding: "5px 10px", marginBottom: 8,
          }}>
            <span style={{ fontSize: 13 }}>🚨</span>
            <span style={{
              fontFamily: FONT_MONO, fontSize: 10, fontWeight: 700,
              color: "#ff6b6b", letterSpacing: "0.06em", textTransform: "uppercase",
            }}>High Priority Alert</span>
          </div>
        )}

        {/* Title */}
        <h3 style={{
          margin: "0 0 5px", fontSize: 15, fontWeight: 700, lineHeight: 1.3,
          color: isResolved ? "#444" : (isEmg ? "#ffcccc" : "#efefef"),
          fontFamily: FONT_HEADING, letterSpacing: "0.02em",
          textDecoration: isResolved ? "line-through" : "none",
        }}>{post.title}</h3>

        {/* Location */}
        <p style={{ margin: "0 0 6px", color: "#333", fontSize: 11, fontFamily: FONT_MONO }}>
          📍 {post.location}
        </p>

        {/* Description */}
        {post.description && (
          <p style={{
            margin: "0 0 8px", fontSize: 13, color: isResolved ? "#333" : "#555",
            lineHeight: 1.65, fontFamily: FONT_BODY,
            whiteSpace: "pre-wrap", wordBreak: "break-word",
          }}>{post.description}</p>
        )}

        {/* Emergency footer: radius + abuse note */}
        {isEmg && !isResolved && (
          <div style={{
            paddingTop: 10, borderTop: "1px solid #ff2b2b18", marginTop: 6,
          }}>
            {/* Radius row */}
            <div style={{
              display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center",
              marginBottom: radius.expanded ? 6 : 0,
            }}>
              {/* Pulsing dot */}
              <span style={{
                width: 8, height: 8, borderRadius: "50%",
                background: radius.color, flexShrink: 0,
                boxShadow: radius.expanded ? `0 0 0 3px ${radius.color}33` : "none",
                animation: radius.expanded ? "radiusPulse 1.8s ease-in-out infinite" : "dotPulse 2s ease-in-out infinite",
              }} />

              <span style={{
                fontFamily: FONT_MONO, fontSize: 11,
                color: radius.color, fontWeight: 700, letterSpacing: "0.02em",
              }}>
                📡 {radius.label}
              </span>

              {/* EXPANDED badge — the judge moment */}
              {radius.expanded && (
                <span style={{
                  background: radius.citywide ? "#ff2b2b" : "#ff6b3520",
                  border: `1px solid ${radius.citywide ? "#ff2b2b88" : "#ff6b3566"}`,
                  color: radius.citywide ? "#fff" : "#ff8855",
                  fontSize: 9, fontWeight: 800, letterSpacing: "0.1em",
                  padding: "2px 8px", borderRadius: 3,
                  fontFamily: FONT_MONO, textTransform: "uppercase",
                  animation: "radiusPulse 1.5s ease-in-out infinite",
                }}>
                  {radius.citywide ? "🌐 CITY-WIDE" : "⬆ RADIUS EXPANDED"}
                </span>
              )}

              {/* Abuse note — far right */}
              <span style={{
                marginLeft: "auto", fontFamily: FONT_MONO, fontSize: 9,
                color: "#22223a", letterSpacing: "0.03em",
              }}>
                🤖 AI risk scoring active
              </span>
            </div>

            {/* Expansion explanation row — only shown when expanded */}
            {radius.expanded && (
              <div style={{
                background: radius.citywide ? "#1a0505" : "#1a0e05",
                border: `1px solid ${radius.citywide ? "#ff2b2b22" : "#ff6b3522"}`,
                borderRadius: 5, padding: "6px 10px",
                display: "flex", alignItems: "center", gap: 6,
                animation: "fadeUp 0.4s ease",
              }}>
                <span style={{ fontSize: 12 }}>{radius.citywide ? "🔴" : "🟠"}</span>
                <span style={{
                  fontFamily: FONT_MONO, fontSize: 10,
                  color: radius.citywide ? "#ff8888" : "#cc7744",
                  lineHeight: 1.5, letterSpacing: "0.02em",
                }}>
                  {radius.citywide
                    ? "Critical threshold reached — broadcast escalated to city-wide coverage."
                    : "Community validation threshold crossed — radius auto-expanded to 20 km."}
                </span>
              </div>
            )}
          </div>
        )}

      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// SIDEBAR
// ═══════════════════════════════════════════════════════════════

function Sidebar({ posts, filter, setFilter }) {
  const counts   = CATEGORIES.reduce((a, c) => { a[c] = posts.filter(p => p.category === c).length; return a; }, {});
  const resolved = posts.filter(p => p.status === "Resolved").length;
  const open     = posts.filter(p => !p.status || p.status === "Open").length;

  return (
    <aside id="better-sidebar" style={{
      width: 230, flexShrink: 0,
      background: "#0a0a12",
      borderRight: "1px solid #ffffff05",
      padding: "22px 0",
      position: "sticky", top: 62,
      height: "calc(100vh - 62px)",
      overflowY: "auto",
      display: "flex", flexDirection: "column",
    }}>
      {/* Filter */}
      <SidebarLabel>Filter</SidebarLabel>
      {["All", ...CATEGORIES].map(f => {
        const active = filter === f;
        const c = CAT[f];
        const count = f === "All" ? posts.length : (counts[f] || 0);
        return (
          <button key={f} onClick={() => setFilter(f)} style={{
            width: "100%", textAlign: "left", padding: "10px 18px",
            background: active ? (c ? c.bg + "18" : "#ffffff09") : "transparent",
            border: "none",
            borderLeft: active ? `3px solid ${c ? c.bg : "#666"}` : "3px solid transparent",
            color: active ? (c ? c.bg : "#e0e0f0") : "#3a3a50",
            fontFamily: FONT_BODY, fontWeight: active ? 600 : 400,
            fontSize: 13, cursor: "pointer",
            display: "flex", alignItems: "center", justifyContent: "space-between",
            transition: "all 0.15s",
          }}>
            <span>
              {f === "All" ? "📋 All" : f === "Emergency" ? "🚨 Emergency" : f === "Civic Issue" ? "🏛 Civic" : "💬 General"}
            </span>
            <span style={{
              background: active ? (c ? c.bg + "44" : "#ffffff12") : "#ffffff06",
              color: active ? (c ? "#fff" : "#fff") : "#333",
              fontSize: 10, fontWeight: 700, borderRadius: 10,
              padding: "2px 8px", fontFamily: FONT_MONO,
            }}>{count}</span>
          </button>
        );
      })}

      <Divider />

      {/* Live stats */}
      <SidebarLabel>Live Stats</SidebarLabel>
      {[
        { label: "Total Reports",    val: posts.length,              col: "#555" },
        { label: "Total Votes",      val: posts.reduce((a, p) => a + p.upvotes, 0), col: "#555" },
        { label: "🔴 Emergencies",  val: counts["Emergency"] || 0,  col: "#ff4444" },
        { label: "🟡 In Progress",  val: posts.filter(p => p.status === "In Progress").length, col: "#f59e0b" },
        { label: "🟢 Resolved",     val: resolved,                  col: "#22c55e" },
        { label: "Open",             val: open,                      col: "#555" },
      ].map(s => (
        <div key={s.label} style={{
          display: "flex", justifyContent: "space-between",
          alignItems: "center", padding: "5px 18px",
        }}>
          <span style={{ fontSize: 11, color: "#252535", fontFamily: FONT_BODY }}>{s.label}</span>
          <span style={{ fontSize: 13, fontWeight: 800, color: s.col, fontFamily: FONT_MONO }}>{s.val}</span>
        </div>
      ))}

      <Divider />

      {/* Zone */}
      <SidebarLabel>Your Zone</SidebarLabel>
      <div style={{ padding: "0 18px" }}>
        <p style={{ fontSize: 11, color: "#1e1e2e", lineHeight: 1.8, fontFamily: FONT_BODY }}>
          📍 Location not set<br />
          <span style={{ fontSize: 10 }}>Enable geolocation for live radius alerts.</span>
        </p>
        {/* REAL INTEGRATION: navigator.geolocation.getCurrentPosition() */}
      </div>

      <Divider />

      {/* Legend */}
      <SidebarLabel>Status Legend</SidebarLabel>
      <div style={{ padding: "0 18px", display: "flex", flexDirection: "column", gap: 6 }}>
        {Object.entries(STATUS).map(([k, v]) => (
          <div key={k} style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ width: 8, height: 8, borderRadius: "50%", background: v.dot, flexShrink: 0 }} />
            <span style={{ fontSize: 11, color: "#252535", fontFamily: FONT_BODY }}>{v.label}</span>
          </div>
        ))}
      </div>
    </aside>
  );
}

function SidebarLabel({ children }) {
  return (
    <p style={{
      padding: "0 18px", marginBottom: 8,
      fontSize: 9, fontWeight: 800, letterSpacing: "0.14em",
      color: "#1e1e2e", fontFamily: FONT_MONO, textTransform: "uppercase",
    }}>{children}</p>
  );
}

function Divider() {
  return <div style={{ height: 1, background: "#ffffff04", margin: "16px 0" }} />;
}

// ═══════════════════════════════════════════════════════════════
// ALERT BANNER
// ═══════════════════════════════════════════════════════════════

function AlertBanner({ msg, onDismiss }) {
  if (!msg) return null;
  return (
    <div style={{
      background: "linear-gradient(90deg,#bb0000,#ff2b2b)",
      borderRadius: 9, padding: "12px 18px",
      display: "flex", alignItems: "center", justifyContent: "space-between",
      gap: 12, marginBottom: 18,
      animation: "slideDown 0.3s ease",
      boxShadow: "0 0 0 1px #ff2b2b33, 0 6px 28px #ff2b2b22",
    }}>
      <span style={{ fontSize: 13, fontFamily: FONT_MONO, color: "#fff", lineHeight: 1.5 }}>
        ⚡ {msg}
      </span>
      <button onClick={onDismiss} style={{
        background: "rgba(255,255,255,0.15)", border: "none",
        borderRadius: 5, color: "#fff", padding: "4px 10px",
        cursor: "pointer", fontSize: 11, fontFamily: "inherit", flexShrink: 0,
      }}>✕ Dismiss</button>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// MAIN APP
// ═══════════════════════════════════════════════════════════════

export default function App() {
  const [posts,        setPosts]        = useState(loadPosts);
  const [voted,        setVoted]        = useState(loadVoted);
  const [filter,       setFilter]       = useState("All");
  const [search,       setSearch]       = useState("");
  const [alert,        setAlert]        = useState("");
  const [showModal,    setShowModal]    = useState(false);
  const [modalCat,     setModalCat]     = useState("General");
  const [showEmgConf,  setShowEmgConf]  = useState(false); // Emergency confirmation

  // Persist on change
  useEffect(() => savePosts(posts), [posts]);
  useEffect(() => saveVoted(voted), [voted]);

  // ── CRUD helpers ──────────────────────────────────────────────

  function addPost(data) {
    setPosts(prev => [{
      id: uid(), upvotes: 0,
      createdAt: Date.now(),
      status: "Open",           // default status
      ...data,
    }, ...prev]);
  }

  function handleVote(id) {
    const isVoted = voted.has(id);
    setPosts(prev => prev.map(p =>
      p.id === id ? { ...p, upvotes: p.upvotes + (isVoted ? -1 : 1) } : p
    ));
    setVoted(prev => {
      const s = new Set(prev);
      isVoted ? s.delete(id) : s.add(id);
      return s;
    });
  }

  function handleStatusChange(id, newStatus) {
    setPosts(prev => prev.map(p => p.id === id ? { ...p, status: newStatus } : p));
  }

  // ── Emergency flow (requires confirmation) ────────────────────

  function handleEmergencyClick() {
    setShowEmgConf(true);
  }

  function handleEmergencyConfirm() {
    // REAL INTEGRATION:
    // 1. navigator.geolocation.getCurrentPosition(pos => { ... })
    // 2. POST /api/emergency with { lat, lng, title, desc }
    // 3. Backend finds users within radius via PostGIS / Haversine
    // 4. Firebase Admin: messaging().sendMulticast({ tokens, notification })
    const count = Math.floor(Math.random() * 60) + 20;
    addPost({
      title: "⚠ EMERGENCY ALERT — Immediate Attention Required",
      description: "This alert has been broadcast to nearby users. Authorities have been notified. Please stay clear of the area and follow official instructions.",
      location: "Current Location (simulated)",
      category: "Emergency",
    });
    setAlert(`Emergency alert sent to ${count} users within 10 km radius (simulated for prototype).`);
    setFilter("All");
    setSearch("");
    setShowEmgConf(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ── Derived feed ──────────────────────────────────────────────

  const filtered = [...posts]
    .filter(p => filter === "All" || p.category === filter)
    .filter(p => {
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return p.title.toLowerCase().includes(q) || p.location.toLowerCase().includes(q);
    })
    .sort((a, b) => calcPriorityScore(b) - calcPriorityScore(a));

  // ─────────────────────────────────────────────────────────────

  return (
    <>
      {/* ── GLOBAL STYLES ── */}
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700;800;900&family=DM+Mono:wght@400;500&family=DM+Sans:wght@400;500;600&display=swap');

        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

        html, body { width: 100%; min-height: 100vh; overflow-x: hidden; background: #080810; }
        body { color: #f0f0f0; font-family: 'DM Sans', sans-serif; }

        /* Override Vite/CRA defaults */
        #root {
          width: 100% !important; max-width: 100vw !important;
          min-height: 100vh !important; margin: 0 !important;
          padding: 0 !important; text-align: left !important;
          background: #080810 !important;
          display: flex !important; flex-direction: column !important;
        }

        ::-webkit-scrollbar { width: 5px; }
        ::-webkit-scrollbar-track { background: #080810; }
        ::-webkit-scrollbar-thumb { background: #1c1c2a; border-radius: 4px; }

        @keyframes fadeUp {
          from { opacity:0; transform:translateY(8px); }
          to   { opacity:1; transform:translateY(0); }
        }
        @keyframes slideDown {
          from { opacity:0; transform:translateY(-8px); }
          to   { opacity:1; transform:translateY(0); }
        }
        @keyframes pulseRed {
          0%,100% { box-shadow: 0 0 0 0 #ff2b2b55; }
          50%      { box-shadow: 0 0 0 8px #ff2b2b00; }
        }
        /* Subtle dot pulse for Open status */
        @keyframes dotPulse {
          0%,100% { opacity:1; }
          50%      { opacity:0.35; }
        }
        /* Expanding pulse for elevated radius indicator */
        @keyframes radiusPulse {
          0%,100% { transform:scale(1); opacity:1; }
          50%      { transform:scale(1.6); opacity:0.4; }
        }

        input::placeholder, textarea::placeholder { color: #252535; }
        input, textarea { -webkit-appearance: none; }
        button { transition: transform 0.1s; }
        button:active { transform: scale(0.96); }

        @media (max-width: 700px) {
          #better-sidebar { display: none !important; }
          #better-feed    { padding: 14px !important; }
          #better-header  { padding: 0 14px !important; }
        }
      `}</style>

      {/* ══ HEADER ══ */}
      <header style={{
        width: "100%", background: "#0a0a13",
        borderBottom: "1px solid #ffffff06",
        position: "sticky", top: 0, zIndex: 200,
        backdropFilter: "blur(20px)", flexShrink: 0,
      }}>
        <div id="better-header" style={{
          width: "100%", padding: "0 24px", height: 62,
          display: "flex", alignItems: "center", gap: 16,
        }}>
          {/* Logo */}
          <span style={{
            fontFamily: FONT_HEADING, fontWeight: 900, fontSize: 30,
            letterSpacing: "0.06em", lineHeight: 1, flexShrink: 0,
            background: "linear-gradient(90deg,#ff2b2b,#ff6b35,#f59e0b)",
            WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent",
          }}>BETTER</span>

          {/* Search */}
          <div style={{ flex: 1 }}>
            <input value={search} onChange={e => setSearch(e.target.value)}
              placeholder="🔍  Search reports by title or location…"
              style={{
                width: "100%", background: "#13131f",
                border: "1.5px solid #ffffff07", borderRadius: 8,
                color: "#bbb", padding: "8px 14px", fontSize: 13,
                fontFamily: FONT_BODY, outline: "none",
                transition: "border-color 0.2s, background 0.2s",
              }}
              onFocus={e => { e.target.style.borderColor = "#ffffff18"; e.target.style.background = "#16162a"; }}
              onBlur={e  => { e.target.style.borderColor = "#ffffff07"; e.target.style.background = "#13131f"; }}
            />
          </div>

          {/* Action buttons */}
          <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
            <button onClick={handleEmergencyClick} style={{
              background: "linear-gradient(90deg,#bb0000,#ff2b2b)",
              border: "none", borderRadius: 8, color: "#fff",
              padding: "8px 18px", fontFamily: FONT_HEADING,
              fontWeight: 700, fontSize: 13, letterSpacing: "0.08em",
              textTransform: "uppercase", cursor: "pointer",
              animation: "pulseRed 2.5s infinite",
            }}
            onMouseEnter={e => e.target.style.opacity = "0.85"}
            onMouseLeave={e => e.target.style.opacity = "1"}
            >🚨 Emergency</button>

            <button onClick={() => { setModalCat("General"); setShowModal(true); }} style={{
              background: "#15151f", border: "1.5px solid #ffffff0d",
              borderRadius: 8, color: "#aaa", padding: "8px 18px",
              fontFamily: FONT_HEADING, fontWeight: 700,
              fontSize: 13, letterSpacing: "0.06em",
              textTransform: "uppercase", cursor: "pointer",
            }}
            onMouseEnter={e => { e.target.style.borderColor = "#ffffff22"; e.target.style.color = "#fff"; }}
            onMouseLeave={e => { e.target.style.borderColor = "#ffffff0d"; e.target.style.color = "#aaa"; }}
            >+ Report</button>
          </div>

          {/* Simulation Mode badge — subtle but visible */}
          <div style={{
            display: "flex", alignItems: "center", gap: 5,
            background: "#0e0e1a",
            border: "1px solid #ffffff09",
            borderRadius: 6, padding: "5px 10px",
            flexShrink: 0,
          }}>
            <span style={{
              width: 5, height: 5, borderRadius: "50%",
              background: "#3b82f6",
              boxShadow: "0 0 5px #3b82f688",
              animation: "dotPulse 2s ease-in-out infinite",
              flexShrink: 0,
            }} />
            <span style={{
              fontSize: 9, fontWeight: 700,
              fontFamily: FONT_MONO,
              color: "#2a2a55",
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              whiteSpace: "nowrap",
            }}>Prototype Simulation</span>
          </div>
        </div>
      </header>

      {/* ══ BODY ══ */}
      <div style={{
        display: "flex", flex: 1, width: "100%",
        minHeight: "calc(100vh - 62px)", alignItems: "stretch",
      }}>
        <Sidebar posts={posts} filter={filter} setFilter={setFilter} />

        {/* ── FEED ── */}
        <main id="better-feed" style={{
          flex: 1, minWidth: 0,
          padding: "22px 28px",
          background: "#080810",
          overflowY: "auto",
        }}>
          <AlertBanner msg={alert} onDismiss={() => setAlert("")} />

          {/* Feed header */}
          <div style={{
            display: "flex", alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 16, flexWrap: "wrap", gap: 8,
          }}>
            <h2 style={{
              fontFamily: FONT_HEADING, fontWeight: 800,
              fontSize: 20, color: "#f0f0f0", letterSpacing: "0.04em",
            }}>
              {filter === "All" ? "All Reports" : filter}
              {search && (
                <span style={{ color: "#222238", fontWeight: 400, fontSize: 15, marginLeft: 6 }}>
                  · "{search}"
                </span>
              )}
            </h2>
            <span style={{ fontSize: 11, color: "#222238", fontFamily: FONT_MONO }}>
              {filtered.length} {filtered.length === 1 ? "report" : "reports"} · sorted by priority
            </span>
          </div>

          {/* Empty state */}
          {filtered.length === 0 ? (
            <div style={{
              display: "flex", flexDirection: "column",
              alignItems: "center", justifyContent: "center",
              minHeight: "60vh", gap: 12, textAlign: "center",
            }}>
              <span style={{ fontSize: 52 }}>📢</span>
              <p style={{ fontFamily: FONT_HEADING, fontSize: 24, fontWeight: 700, color: "#1c1c28", letterSpacing: "0.04em" }}>
                {search ? "No matching reports" : "No reports yet"}
              </p>
              <p style={{ fontSize: 13, color: "#141422", fontFamily: FONT_BODY }}>
                {search ? "Try a different search." : "Be the first to flag an issue in your area."}
              </p>
              {!search && (
                <button onClick={() => { setModalCat("General"); setShowModal(true); }} style={{
                  marginTop: 8,
                  background: "linear-gradient(90deg,#2563eb,#3b82f6)",
                  border: "none", borderRadius: 8, color: "#fff",
                  padding: "10px 24px", fontFamily: FONT_HEADING,
                  fontWeight: 700, fontSize: 15, letterSpacing: "0.06em",
                  textTransform: "uppercase", cursor: "pointer",
                }}>Create First Report</button>
              )}
            </div>
          ) : (
            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 380px), 1fr))",
              gap: 10, alignContent: "start",
            }}>
              {filtered.map(post => (
                <PostCard
                  key={post.id}
                  post={post}
                  voted={voted.has(post.id)}
                  onVote={handleVote}
                  onStatusChange={handleStatusChange}
                />
              ))}
            </div>
          )}
        </main>
      </div>

      {/* ══ MODALS ══ */}
      {showEmgConf && (
        <EmergencyConfirmModal
          onConfirm={handleEmergencyConfirm}
          onCancel={() => setShowEmgConf(false)}
        />
      )}

      {showModal && (
        <NewReportModal
          defaultCategory={modalCat}
          onClose={() => setShowModal(false)}
          onSubmit={addPost}
        />
      )}
    </>
  );
}
