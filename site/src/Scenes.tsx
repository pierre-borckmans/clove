import { byOs, bytes, done } from "./bench/data";
import { CloneName, Mark, SuggestionLabel } from "./visuals";

export function Threads({ merge = false }: { merge?: boolean }) {
  return (
    <svg
      className="threads"
      viewBox="0 0 100 48"
      preserveAspectRatio="none"
      fill="none"
      aria-hidden="true"
    >
      {[-1, 1].map((side) => (
        <path
          key={side}
          d={
            merge
              ? `M${50 + side * 26} 0C${50 + side * 26} 32 50 12 50 48`
              : `M50 0C50 32 ${50 + side * 26} 12 ${50 + side * 26} 48`
          }
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
}

export function WarmImage() {
  const run = byOs.macos.find((r) => r.repo.id === "next.js");
  const time = run && done(run.cells.clove);
  const disk = run && done(run.cells.clove, "disk_bytes");
  return (
    <figure className="scene">
      <div className="fan-out">
        <div className="source">
          <strong>
            <Mark size={24} />
            Golden image
          </strong>
          <code>node_modules/</code>
          <code>build/</code>
          <code>.env</code>
        </div>
        <svg viewBox="0 0 100 150" fill="none" preserveAspectRatio="none" aria-hidden="true">
          {[25, 75, 125].map((y) => (
            <path key={y} vectorEffect="non-scaling-stroke" d={`M0 75C50 75 50 ${y} 100 ${y}`} />
          ))}
        </svg>
        <div className="outputs">
          {["feat/login", "fix/cache", "docs/api"].map((name) => (
            <CloneName key={name}>{name}</CloneName>
          ))}
        </div>
      </div>
      {time && disk ? (
        <figcaption>
          Next.js on macOS · warm caches{" "}
          <b>
            {time.toFixed(2)} s · {bytes(disk)} added
          </b>
        </figcaption>
      ) : null}
    </figure>
  );
}

export function AgentPair() {
  return (
    <figure className="scene">
      <div className="twins">
        {[
          ["claude", "Claude Code", "feat/login", "pnpm dev", "localhost:5183"],
          ["codex", "Codex", "fix/cache", "pnpm dev", "localhost:5273"],
        ].map(([icon, name, branch, cmd, result]) => (
          <div className="mini-shell" key={name}>
            <strong>
              <img alt="" src={`/agents/${icon}.svg`} width="19" height="19" />
              {name}
            </strong>
            <CloneName>{branch}</CloneName>
            <code>$ {cmd}</code>
            <code>{result}</code>
          </div>
        ))}
      </div>
      <figcaption>
        Two Vite servers <b>Using CLOVE_PORT_OFFSET</b>
      </figcaption>
    </figure>
  );
}

export function SetupOverview() {
  return (
    <figure className="scene">
      <div className="twins">
        <div className="branch-node">
          <code>go mod download</code>
          <span>Dependencies</span>
        </div>
        <div className="branch-node">
          <code>make generate</code>
          <span>Generated files</span>
        </div>
      </div>
      <Threads merge />
      <div className="scene-result">
        <strong>
          <Mark size={24} />
          Golden image
        </strong>
        <span>Ready for new worktrees</span>
      </div>
    </figure>
  );
}

export function Setup() {
  return (
    <figure className="scene">
      <div className="twins">
        {["feat/login", "fix/cache"].map((name) => (
          <div key={name} className="branch-node">
            <CloneName>{name}</CloneName>
            <span>✓ Generated client</span>
          </div>
        ))}
      </div>
      <Threads merge />
      <div className="scene-result">
        <SuggestionLabel>Suggested step</SuggestionLabel>
        <code>pnpm exec prisma generate</code>
      </div>
    </figure>
  );
}

export function Review() {
  return (
    <figure className="scene">
      <div className="review-line">
        <strong>
          #42 · <CloneName>fix/cache</CloneName>
        </strong>
        <span>Changes requested</span>
      </div>
      <div className="checks">
        <span>✓ Lint</span>
        <span>✓ Build</span>
        <span>× Tests</span>
      </div>
      <div className="scene-result">
        <strong>
          <img width="19" height="19" src="/agents/codex.svg" alt="" />
          Codex
        </strong>
        <span>Cache invalidation · 8 min ago</span>
      </div>
    </figure>
  );
}

export function Fork() {
  return (
    <figure className="scene">
      <div className="scene-result">
        <CloneName>feat-login</CloneName>
        <span>3 uncommitted files</span>
      </div>
      <Threads />
      <div className="twins">
        {["login-passkey", "login-link"].map((name, i) => (
          <div key={name} className="branch-node">
            <CloneName>{name}</CloneName>
            <span>{i === 0 ? "Passkey" : "Magic link"}</span>
            <span className="file-stack" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          </div>
        ))}
      </div>
    </figure>
  );
}

export function Prune() {
  return (
    <figure className="scene">
      {[
        ["feat/login", "Merged", "In trash"],
        ["fix/cache", "Local edits", "Kept"],
        ["docs/api", "Open PR", "Kept"],
      ].map(([branch, status, result]) => (
        <div className="prune-line" key={branch}>
          <CloneName>{branch}</CloneName>
          <span>{status}</span>
          <b>{result}</b>
        </div>
      ))}
      <figcaption>
        Recover from trash <code>clove restore feat-login</code>
      </figcaption>
    </figure>
  );
}

export function AgentOverview() {
  return (
    <figure className="scene">
      <div className="twins">
        {["Claude Code", "Codex"].map((name, i) => (
          <div className="mini-shell" key={name}>
            <strong>
              <img
                alt=""
                src={i ? "/agents/codex.svg" : "/agents/claude.svg"}
                width="19"
                height="19"
              />
              {name}
            </strong>
            <CloneName>{i ? "fix/cache" : "feat/login"}</CloneName>
            <code>{i ? "$ pnpm test" : "$ pnpm dev"}</code>
            <code>{i ? "✓ 8 passed" : "localhost:5183"}</code>
          </div>
        ))}
      </div>
      <figcaption>
        Two live sessions <b>Separate working files</b>
      </figcaption>
    </figure>
  );
}
export function Experiments() {
  return (
    <figure className="scene">
      <div className="scene-result">
        <CloneName>feat-login</CloneName>
        <span>Checkpoint · before-refactor</span>
      </div>
      <Threads />
      <div className="twins">
        <div className="branch-node">
          <CloneName>login-passkey</CloneName>
          <span>+84 lines · −12</span>
        </div>
        <div className="branch-node">
          <CloneName>login-link</CloneName>
          <span>+52 lines · −24</span>
        </div>
      </div>
    </figure>
  );
}
export function Management() {
  return (
    <figure className="scene">
      {["feat/login", "fix/cache", "docs/api"].map((name, i) => (
        <div className="prune-line" key={name}>
          <CloneName>{name}</CloneName>
          <span>{["Billing", "Billing", "Docs"][i]}</span>
          <b>{["Merged", ":5273", ":3000"][i]}</b>
        </div>
      ))}
      <figcaption>
        2 groups <b>3 worktrees</b>
      </figcaption>
    </figure>
  );
}
