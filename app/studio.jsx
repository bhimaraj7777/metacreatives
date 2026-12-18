import { useState, useEffect } from "react";
import { Sparkles, Download, ArrowUpRight, ScanEye } from "lucide-react";
import { db } from "./cloud";
import {
  review,
  evidence,
  brief,
  patterns,
  opportunity,
  formatValue as val,
} from "../strategy.mjs";
import { sections, validate } from "../ai/model.mjs";
function waitFor(el, event) {
  return new Promise((ok, fail) => {
    const timer = setTimeout(() => end(false), 10000);
    const end = (success) => {
      clearTimeout(timer);
      el["on" + event] = el.onerror = null;
      success
        ? ok()
        : fail(Error("Could not sample media. Try another image or video."));
    };
    el["on" + event] = () => end(true);
    el.onerror = () => end(false);
  });
}
async function sample(file) {
  const video = file.type.startsWith("video/"),
    el = document.createElement(video ? "video" : "img"),
    url = URL.createObjectURL(file);
  try {
    const ready = waitFor(el, video ? "loadeddata" : "load");
    el.muted = true;
    el.preload = "auto";
    el.src = url;
    await ready;
    const width = el.videoWidth || el.naturalWidth,
      height = el.videoHeight || el.naturalHeight,
      scale = Math.min(1, 800 / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, width * scale);
    canvas.height = Math.max(1, height * scale);
    const shots = [];
    for (let f of video ? [0.04, 0.45, 0.88] : [0]) {
      if (video) {
        if (!Number.isFinite(el.duration) || el.duration <= 0)
          throw Error("Missing duration");
        const ready = waitFor(el, "seeked");
        el.currentTime = el.duration * f;
        await ready;
      }
      canvas.getContext("2d").drawImage(el, 0, 0, canvas.width, canvas.height);
      shots.push(canvas.toDataURL("image/jpeg", 0.78));
    }
    return shots;
  } finally {
    el.removeAttribute("src");
    URL.revokeObjectURL(url);
  }
}
function download(text) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([text], { type: "text/plain;charset=utf-8" }),
  );
  link.download = "creative-brief.txt";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
async function request(body) {
  const { data, error } = await db.functions.invoke("creative-analysis", {
    body,
  });
  if (error) {
    const e = await error.context?.json?.().catch(() => null);
    throw Error(
      e?.error ||
        "Unable to reach the AI service. Try again or use the local brief.",
    );
  }
  return data;
}
function Plan({ plan, label, header, apply }) {
  const lines = Object.entries(sections).filter(([k]) => plan[k]);
  return (
    <section className="plan">
      <div className="row">
        <h2 className="grow">{label}</h2>
        <button
          onClick={() =>
            download(
              [
                header,
                label,
                ...lines.map(
                  ([k, title]) => title + "\n" + [plan[k]].flat().join("\n"),
                ),
              ].join("\n\n"),
            )
          }
        >
          <Download size={15} />
          Download brief
        </button>
      </div>
      <p>
        Draft for review. Validate product claims and test the hypothesis before
        changing spend.
      </p>
      {lines.map(([k, title]) => (
        <div className="block" key={k}>
          <b>{title}</b>
          {Array.isArray(plan[k]) ? (
            <ol>
              {plan[k].map((v, i) => (
                <li key={i}>{v}</li>
              ))}
            </ol>
          ) : (
            <p>{plan[k]}</p>
          )}
        </div>
      ))}
      {plan.tags && (
        <button onClick={() => apply(plan.tags)}>Apply suggested tags</button>
      )}
    </section>
  );
}
export default function Studio({
  list,
  initial,
  choose,
  strategy,
  inspect,
  edit,
  workspace,
  prior,
  from,
  end,
  currency,
  money,
  t,
  thumb,
  cache,
  store,
  scope,
  switchPage,
}) {
  const r = list.find((x) => x.id === initial) || list[0];
  const draftKey = JSON.stringify(["draft", r.id, from, end]);
  const [context, C] = useState(
    cache[JSON.stringify([scope, draftKey])] || {
      product: "",
      audience: "",
      language: "English",
      ratio: "9:16",
      cta: "",
      transcript: "",
      message: "",
    },
  );
  const [images, M] = useState([]),
    [busy, B] = useState(false),
    [error, E] = useState(""),
    [consent, Y] = useState(false),
    [allowed, A] = useState(null);
  const eligible = workspace?.id && workspace.role === "Owner";
  useEffect(() => {
    let stop = false;
    if (eligible)
      request({ workspace: workspace.id, action: "status" })
        .then((d) => {
          if (!stop) A(d.ready);
        })
        .catch(() => {
          if (!stop) A(false);
        });
    return () => {
      stop = true;
    };
  }, [eligible, workspace?.id]);
  const findings = review(r, t),
    facts = evidence(r, t, prior[r.id], { from, end }, currency);
  const groups = patterns(list),
    period = from + " – " + end,
    header = [
      r.name,
      r.objective,
      period,
      currency,
      findings.status,
      findings.advice,
    ].join(" · ");
  const input = {
    facts,
    creative: { copy: r.copy, headline: r.headline, cta: r.cta, tags: r.tags },
    context,
    media:
      images.length === 3
        ? "Three sampled frames at 4%, 45% and 88% of duration. No audio."
        : images.length
          ? "One image"
          : "No visual input.",
    guidance: findings.advice,
  };
  const key = JSON.stringify([r.id, facts, context, r.headline, r.copy, r.cta]);
  const saved = cache[JSON.stringify([scope, key])];
  function patch(p) {
    store(draftKey, { ...context, ...p });
    C({ ...context, ...p });
    Y(false);
  }
  async function generate() {
    B(true);
    E("");
    try {
      let result = await request({
        workspace: workspace.id,
        action: "generate",
        input,
        images,
        consent,
      });
      store(key, {
        plan: validate(result.plan),
        label: "AI hypotheses · " + result.model,
        media: input.media,
      });
      Y(false);
    } catch (e) {
      E(e.message);
    } finally {
      B(false);
    }
  }
  const top = Object.entries(Object.groupBy(list, (x) => review(x, t).status));
  const idea = opportunity(groups, list, r.objective);
  return (
    <div className={strategy ? "studio strategy" : "studio"}>
      <section className="studioHead">
        <button
          onClick={() => {
            switchPage(strategy ? 12 : 6);
          }}
        >
          {strategy ? "Open AI Insights" : "Compare patterns & budgets"}
        </button>
        <div className="row">
          <div className="grow">
            <h2>
              {strategy ? "Build your next creative test" : "Review a creative"}
            </h2>
            <p>
              {period} · {list.length} ads · {currency}
            </p>
          </div>
          <select
            disabled={busy}
            aria-label="Choose creative"
            value={r.id}
            onChange={(e) => choose(e.target.value)}
          >
            {list.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
          <button onClick={() => inspect(r.id)}>
            Details <ArrowUpRight size={15} />
          </button>
        </div>
      </section>
      <div className="studioCols" id="builder">
        <div>
          <section>
            <div className="row">
              <div className="preview">{thumb(r)}</div>
              <div className="grow">
                <em>{findings.status}</em>
                <h2>{r.name}</h2>
                <p>
                  {r.objective} · {r.confidence} confidence
                </p>
              </div>
            </div>
            <div className="factline">
              {[
                ["Spend", money(r.spend)],
                ["Results", r.results ?? "—"],
                ["Score", r.score ?? "—"],
              ].map(([k, v]) => (
                <div key={k}>
                  {k}
                  <strong>{v}</strong>
                </div>
              ))}
            </div>
            <h3>Measured performance</h3>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>Metric</th>
                    <th>Current</th>
                    <th>Previous</th>
                    <th>Target</th>
                  </tr>
                </thead>
                <tbody>
                  {findings.checks.map((x) => (
                    <tr key={x.k}>
                      <td>{x.k}</td>
                      <td className={x.ratio >= 1 ? "good" : "bad"}>
                        {val(x.k, x.v)}
                      </td>
                      <td>{val(x.k, prior[r.id]?.[x.k])}</td>
                      <td>{val(x.k, x.target)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              {findings.checks.length
                ? "Previous uses the preceding equal-length date window. Missing inputs appear as dashes."
                : "No comparable metrics. Check mapped fields and objective."}
            </p>
            {r.flags.length > 0 && (
              <p>Fatigue signals · {r.flags.join(", ")}</p>
            )}
            <div className="callout">
              <b>Recommended action</b>
              <p>{findings.advice}</p>
              <b>Test idea · {findings.change}</b>
              <p>{findings.instruction}</p>
            </div>
            <label>
              Creative tags
              <input
                placeholder="UGC, Kannada, Product demo"
                value={r.tags || ""}
                onChange={(e) => {
                  Y(false);
                  edit(r, { tags: e.target.value });
                }}
              />
            </label>
          </section>
          <section>
            <h2>Brief inputs</h2>
            <p>Use only details you can substantiate. Leave unknowns blank.</p>
            <div className="inputs">
              {Object.entries({
                product: "Product or service",
                audience: "Audience",
                cta: "Preferred CTA",
                language: "AI output language",
              }).map(([k, v]) => (
                <label key={k}>
                  {v}
                  <input
                    maxLength={160}
                    value={context[k]}
                    onChange={(e) => patch({ [k]: e.target.value })}
                  />
                </label>
              ))}
            </div>
            <label>
              Aspect ratio
              <select
                value={context.ratio}
                onChange={(e) => patch({ ratio: e.target.value })}
              >
                {["9:16", "4:5", "1:1", "16:9"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <label>
              Offer or key message
              <textarea
                maxLength={1200}
                value={context.message}
                onChange={(e) => patch({ message: e.target.value })}
              />
            </label>
            <button
              onClick={() =>
                store(key, {
                  plan: brief(r, t, context),
                  label: "Local test brief · English",
                })
              }
            >
              Build local brief
            </button>
          </section>
        </div>
        <div>
          <section>
            <div className="row">
              <Sparkles size={18} color="#6552e9" />
              <h2>AI creative analysis</h2>
            </div>
            <p>
              {!eligible
                ? "Sign in as a workspace owner to enable OpenAI. Local analysis and briefs work here."
                : allowed === null
                  ? "Checking AI access…"
                  : allowed
                    ? "Ready · OpenAI · Up to 20 requests per UTC day"
                    : "AI unavailable. Check the API key and approved email in Supabase Edge Function Secrets."}
            </p>
            <label>
              Transcript or additional ad copy
              <textarea
                maxLength={3500}
                placeholder="Optional · paste the spoken words here"
                value={context.transcript}
                onChange={(e) => patch({ transcript: e.target.value })}
              />
            </label>
            <label>
              Optional image or video
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
                disabled={busy}
                onChange={async (e) => {
                  let file = e.target.files[0];
                  M([]);
                  Y(false);
                  E("");
                  if (!file) return;
                  B(true);
                  try {
                    M(await sample(file));
                  } catch {
                    E("Unable to preview media. Try a JPEG, PNG or MP4.");
                  } finally {
                    B(false);
                  }
                }}
              />
            </label>
            <div className="row">
              {images.map((v, i) => (
                <img key={i} alt={"Sample " + (i + 1)} src={v} />
              ))}
            </div>
            <p>{input.media} Only the previews shown here can be sent.</p>
            <label className="row">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => Y(e.target.checked)}
              />
              I authorize sending the selected metrics, targets, tags, copy,
              brief inputs and previews to OpenAI. API charges may apply.
            </label>
            <button
              className="primary"
              disabled={!allowed || busy || !consent}
              onClick={generate}
            >
              <ScanEye size={16} />
              {busy ? "Processing…" : "Generate AI analysis"}
            </button>
            <p role="status">{error}</p>
          </section>
          {saved && (
            <p>
              Last generated for these brief inputs. {saved.media} Generate
              again after changing tags or media.
            </p>
          )}
          <Plan
            label={saved?.label || "Suggested test · local preview"}
            header={header}
            plan={saved?.plan || brief(r, t, context)}
            apply={(tags) =>
              edit(r, {
                tags: [
                  ...new Set([
                    ...(r.tags || "")
                      .split(",")
                      .map((x) => x.trim())
                      .filter(Boolean),
                    ...tags,
                  ]),
                ].join(", "),
              })
            }
          />
        </div>
      </div>
      {strategy && (
        <>
          <section>
            <h2>Next test · {r.objective}</h2>
            {idea ? (
              <div className="callout">
                <b>
                  Compare {idea.a.tag} with {idea.b.tag}
                </b>
                <p>
                  {idea.a.primary} was {val(idea.a.primary, idea.a.value)}{" "}
                  across {idea.a.count} ads with “{idea.a.tag}” and{" "}
                  {val(idea.b.primary, idea.b.value)} across {idea.b.count} with
                  “{idea.b.tag}”. Audience and delivery may explain this
                  difference.
                </p>
                <p>
                  Produce two versions of the same message. Change only the
                  featured characteristic and compare {idea.a.primary} at equal
                  spend.
                </p>
                <button onClick={() => inspect(idea.a.ids[0])}>
                  Review an example
                </button>
              </div>
            ) : (
              <p>
                There is too little comparable evidence to rank patterns. Start
                with the selected ad and test one variable.
              </p>
            )}
            <p>
              Screening rule · two non-overlapping groups with the same
              objective, at least three scored ads of medium or high confidence
              and five results each. This is an exploratory comparison.
            </p>
            <button
              onClick={() =>
                document.getElementById("builder").scrollIntoView()
              }
            >
              Go to brief builder
            </button>
          </section>
          <section>
            <h2>Budget recommendations</h2>
            <p>Advisory only. Review the ads contributing to each total.</p>
            {top.map(([status, rs]) => {
              const amount = rs.every((x) => x.spend != null)
                  ? rs.reduce((a, x) => a + x.spend, 0)
                  : null,
                total = list.every((x) => x.spend != null)
                  ? list.reduce((a, x) => a + x.spend, 0)
                  : null;
              return (
                <details key={status}>
                  <summary>
                    {status} · {rs.length} ads · {money(amount)}{" "}
                    {total > 0 && amount != null
                      ? " · " + ((100 * amount) / total).toFixed(1) + "%"
                      : ""}
                  </summary>
                  {rs.map((x) => (
                    <button key={x.id} onClick={() => inspect(x.id)}>
                      {x.name}
                    </button>
                  ))}
                </details>
              );
            })}
          </section>
          <section>
            <h2>Patterns by tag and format</h2>
            <p>
              Groups can overlap. Differences in returns suggest hypotheses for
              testing.
            </p>
            {groups.length ? (
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      {[
                        "Tag",
                        "Objective",
                        "Ads",
                        "Spend",
                        "Results",
                        "Primary metric",
                      ].map((x) => (
                        <th key={x}>{x}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {groups.map((g) => (
                      <tr key={JSON.stringify([g.tag, g.objective])}>
                        <td>
                          <details>
                            <summary>{g.tag}</summary>
                            {g.ids.map((id) => (
                              <button key={id} onClick={() => inspect(id)}>
                                {list.find((x) => x.id === id)?.name}
                              </button>
                            ))}
                          </details>
                        </td>
                        <td>{g.objective}</td>
                        <td>{g.count}</td>
                        <td>{money(g.spend)}</td>
                        <td>{g.results ?? "—"}</td>
                        <td>
                          {g.primary} {val(g.primary, g.value)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p>Add tags above to compare creative approaches.</p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
