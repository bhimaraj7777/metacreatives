import Papa from "papaparse";
import { useState } from "react";
import { fields, weights, dedupe, date } from "../engine.mjs";
export async function save(rows, xlsx = false) {
  let data;
  if (xlsx) {
    const write = (await import("write-excel-file/universal-single-thread"))
      .default;
    const keys = Object.keys(rows[0]);
    data = await write(
      [
        keys.map((value) => ({ value, fontWeight: "bold" })),
        ...rows.map((r) =>
          keys.map((k) =>
            typeof r[k] === "number" ? r[k] : String(r[k] ?? ""),
          ),
        ),
      ],
      { sheet: "Performance", columns: keys.map(() => ({ width: 22 })) },
    ).toBlob();
  } else data = Papa.unparse(rows, { escapeFormulae: true });
  let a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data]));
  a.download = "Creative-Score." + (xlsx ? "xlsx" : "csv");
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const aliases = {
  day: "date|reporting starts|day",
  id: "ad id|id",
  name: "ad name|name",
  campaign: "campaign name|campaign",
  set: "ad set name|set",
  spend: "amount spent|spend",
  clicks: "link clicks|clicks",
  revenue: "purchases conversion value|purchase conversion value|revenue",
  views: "landing page views|views",
  three: "3-second video plays|three",
  chats: "messaging conversations started|chats",
  thru: "thruplays|thru",
  end: "video plays at 100%|end",
};
export default function Upload({ commit, history }) {
  let [rows, R] = useState([]),
    [map, M] = useState({}),
    [msg, S] = useState(""),
    [objective, O] = useState("Purchase"),
    [currency, C] = useState("INR");
  let keys = [
    "id",
    "day",
    "name",
    "campaign",
    "set",
    "format",
    "duration",
    "creativeId",
    "headline",
    "copy",
    "cta",
    ...fields,
  ];
  async function read(file) {
    try {
      R([]);
      S("Reading…");
      if (!file || file.size > 10000000)
        throw Error("Choose a file under 10 MB");
      let data = [];
      if (/xlsx$/i.test(file.name)) {
        const { readSheet } =
          await import("read-excel-file/universal-single-thread");
        data = (await readSheet(file)).map((row) =>
          row.map((v) => (v instanceof Date ? date(0, v) : String(v ?? ""))),
        );
      } else {
        let p = Papa.parse(await file.text(), { skipEmptyLines: "greedy" });
        if (p.errors.some((x) => x.type === "Quotes"))
          throw Error("Invalid CSV quotes");
        data = p.data;
      }
      let h = data.shift().map((x) => x.trim());
      if (
        !data.length ||
        new Set(h).size !== h.length ||
        data.some((x) => x.length > h.length)
      )
        throw Error("Check headers and row widths");
      M(
        Object.fromEntries(
          keys.map((k) => [
            k,
            h.find((x) =>
              (aliases[k] || k.toLowerCase())
                .split("|")
                .includes(x.toLowerCase().replace(/\s*\([a-z]{3}\)$/, "")),
            ) || "",
          ]),
        ),
      );
      R(
        data.map((line) =>
          Object.fromEntries(h.map((x, i) => [x, line[i]?.trim() || ""])),
        ),
      );
      S("");
    } catch (e) {
      S(e.message);
    }
  }
  function submit() {
    try {
      let list = rows.map((row, i) => {
        let a = { objective };
        for (let k of keys) {
          let v = row[map[k]];
          if (!v || v === "—" || v === "--") continue;
          if (fields.includes(k) || k === "duration") {
            v = Number(v.replace(/[,₹$€£]/g, ""));
            if (!Number.isFinite(v) || v < 0)
              throw Error("Invalid " + k + " at row " + (i + 2));
          }
          a[k] = v;
        }
        if (
          !a.id ||
          !/^\d{4}-\d\d-\d\d$/.test(a.day) ||
          date(0, a.day) !== a.day ||
          a.spend == null
        )
          throw Error(
            "Row " + (i + 2) + " needs Ad ID, daily date YYYY-MM-DD and spend",
          );
        a.name ||= a.id;
        return a;
      });
      let unique = dedupe(list);
      if (
        unique.length !== list.length &&
        !confirm("Duplicate ad days. Keep last row per ad and day?")
      )
        return;
      commit(unique, currency);
    } catch (e) {
      S(e.message);
    }
  }
  return (
    <section
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        read(e.dataTransfer.files[0]);
      }}
    >
      <h2>Drop a daily CSV or XLSX report here</h2>
      <p>
        One account and objective per file. Use text IDs and ISO dates. Replaces
        the current report.
      </p>
      <input
        type="file"
        accept=".csv,.xlsx"
        onChange={(e) => read(e.target.files[0])}
      />
      <button
        onClick={() =>
          save([
            {
              id: "A1",
              day: date(),
              name: "Example",
              spend: 500,
              impressions: 4000,
              clicks: 100,
              purchases: 5,
              revenue: 1800,
            },
          ])
        }
      >
        Sample CSV
      </button>
      {rows.length > 0 && (
        <>
          <h3>
            {rows.length} rows · {rows.map((x) => x[map.day]).sort()[0]} –{" "}
            {rows
              .map((x) => x[map.day])
              .sort()
              .at(-1)}
          </h3>
          <select value={objective} onChange={(e) => O(e.target.value)}>
            {Object.keys(weights).map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <select value={currency} onChange={(e) => C(e.target.value)}>
            {["INR", "USD", "GBP", "EUR", "AED", "AUD", "CAD"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <div className="scroll">
            <table>
              <tbody>
                {keys.map((k) => (
                  <tr key={k}>
                    <td>{k}</td>
                    <td>
                      <select
                        value={map[k]}
                        onChange={(e) => M({ ...map, [k]: e.target.value })}
                      >
                        <option value="">Unavailable</option>
                        {Object.keys(rows[0]).map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                      </select>
                    </td>
                    {rows.slice(0, 3).map((r, i) => (
                      <td key={i}>{r[map[k]]}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button className="primary" onClick={submit}>
            Import report
          </button>
        </>
      )}
      <p role="alert">{msg}</p>
      <h3>Import history</h3>
      {history.map((h, i) => (
        <p key={i}>{h}</p>
      ))}
    </section>
  );
}
