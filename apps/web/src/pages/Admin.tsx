import type { AdminAccountLookup, AdminVipEntry } from "@musicover/shared";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { SiteHeader } from "../components/SiteHeader.js";
import { VipBadge } from "../components/PlayerName.js";
import { Button, Card, Notice, Screen } from "../components/ui.js";
import { call, useAccount } from "../lib/account.js";
import { errorMessage } from "../lib/api.js";

const adminApi = {
  me: () => call<{ admin: true }>("GET", "/api/admin/me"),
  list: () => call<{ vips: AdminVipEntry[] }>("GET", "/api/admin/vip"),
  lookup: (code: string) =>
    call<AdminAccountLookup>(
      "GET",
      `/api/admin/accounts/${encodeURIComponent(code)}`,
    ),
  grant: (code: string, days: number | null) =>
    call<AdminAccountLookup>(
      "POST",
      "/api/admin/vip",
      JSON.stringify({ code, days }),
      "application/json",
    ),
  revoke: (userId: string) =>
    call<{ ok: true }>(
      "DELETE",
      `/api/admin/vip/${encodeURIComponent(userId)}`,
    ),
};

const DURATIONS = [
  { days: 30, label: "1 mois" },
  { days: 90, label: "3 mois" },
  { days: 365, label: "1 an" },
  { days: null, label: "Sans fin" },
] as const;

const formatCode = (c: string) => `${c.slice(0, 4)}-${c.slice(4)}`;
const formatDate = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString("fr-FR", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "sans fin";

/**
 * Interface d'administration cachée (demande de Tim, 02/12/2026) : donner ou retirer le statut VIP
 * par code ami. Aucun lien n'y mène ; le serveur répond « introuvable » à tout compte non admin.
 */
export function AdminPage() {
  const { account, googleEnabled, loading } = useAccount();
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [vips, setVips] = useState<AdminVipEntry[]>([]);
  const [code, setCode] = useState("");
  const [days, setDays] = useState<number | null>(30);
  const [found, setFound] = useState<AdminAccountLookup | null>(null);
  const [message, setMessage] = useState<{
    tone: "info" | "error";
    text: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(
    () => adminApi.list().then((r) => setVips(r.vips)),
    [],
  );

  useEffect(() => {
    if (loading) return;
    if (!account) return setAllowed(false);
    adminApi
      .me()
      .then(() => {
        setAllowed(true);
        return reload();
      })
      .catch(() => setAllowed(false));
  }, [account, loading, reload]);

  async function onLookup(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    setFound(null);
    try {
      setFound(await adminApi.lookup(code.trim()));
    } catch (err) {
      setMessage({ tone: "error", text: errorMessage(err) });
    }
  }

  async function onGrant() {
    if (!found) return;
    setBusy(true);
    try {
      const res = await adminApi.grant(found.friendCode, days);
      setFound(res);
      setMessage({
        tone: "info",
        text: `${res.nickname} est VIP (${days ? `jusqu’au ${formatDate(res.vip?.until ?? null)}` : "sans fin"}).`,
      });
      await reload();
    } catch (err) {
      setMessage({ tone: "error", text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  async function onRevoke(v: { userId: string; nickname: string }) {
    if (!window.confirm(`Retirer le statut VIP de ${v.nickname} ?`)) return;
    try {
      await adminApi.revoke(v.userId);
      setMessage({ tone: "info", text: `${v.nickname} n’est plus VIP.` });
      if (found?.userId === v.userId) setFound({ ...found, vip: null });
      await reload();
    } catch (err) {
      setMessage({ tone: "error", text: errorMessage(err) });
    }
  }

  return (
    <Screen width="wide">
      <SiteHeader
        account={account}
        googleEnabled={googleEnabled}
        loading={loading}
      />
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
        {allowed === null ? (
          <Notice>Chargement…</Notice>
        ) : !allowed ? (
          <Notice>Page introuvable.</Notice>
        ) : (
          <>
            <h1 className="flex items-center gap-2 text-3xl font-black tracking-tight">
              Administration <VipBadge size="md" />
            </h1>
            {message && <Notice tone={message.tone}>{message.text}</Notice>}
            <Card className="flex flex-col gap-3">
              <h2 className="font-bold">Donner le statut VIP</h2>
              <form onSubmit={onLookup} className="flex gap-2">
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="Code ami (ABCD-1234)"
                  aria-label="Code ami"
                  maxLength={12}
                  autoCapitalize="characters"
                  className="min-h-11 w-full min-w-0 flex-1 rounded-xl border border-line bg-bg px-3 uppercase placeholder:normal-case"
                />
                <button
                  type="submit"
                  className="min-h-11 shrink-0 rounded-xl bg-fg px-5 font-medium text-bg"
                >
                  Chercher
                </button>
              </form>
              {found && (
                <div className="flex flex-col gap-3 rounded-xl border border-line p-3">
                  <p>
                    <strong>{found.nickname}</strong>{" "}
                    <span className="text-muted">
                      · {formatCode(found.friendCode)}
                    </span>
                    <br />
                    <span className="text-sm text-muted">
                      {found.vip
                        ? `VIP depuis le ${formatDate(found.vip.since)}, ${found.vip.until ? `jusqu’au ${formatDate(found.vip.until)}` : "sans fin"}`
                        : "Pas VIP"}
                    </span>
                  </p>
                  <div
                    className="flex flex-wrap gap-2"
                    role="radiogroup"
                    aria-label="Durée"
                  >
                    {DURATIONS.map((d) => (
                      <button
                        key={d.label}
                        type="button"
                        role="radio"
                        aria-checked={days === d.days}
                        onClick={() => setDays(d.days)}
                        className={`min-h-10 rounded-full border px-4 text-sm font-medium ${days === d.days ? "border-transparent bg-fg text-bg" : "border-line text-muted"}`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                  <Button
                    type="button"
                    onClick={() => void onGrant()}
                    busy={busy}
                  >
                    {found.vip ? "Changer la durée" : "Rendre VIP"}
                  </Button>
                </div>
              )}
            </Card>
            <Card className="flex flex-col gap-3">
              <h2 className="font-bold">VIP actifs ({vips.length})</h2>
              {vips.length === 0 ? (
                <p className="text-sm text-muted">Aucun VIP pour l’instant.</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {vips.map((v) => (
                    <li
                      key={v.userId}
                      className="flex items-center justify-between gap-3 rounded-xl bg-surface px-3 py-2"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium">
                          {v.nickname}{" "}
                          <span className="text-muted">
                            · {formatCode(v.friendCode)}
                          </span>
                        </span>
                        <span className="text-xs text-muted">
                          {v.until
                            ? `Jusqu’au ${formatDate(v.until)}`
                            : "Sans fin"}{" "}
                          ·{" "}
                          {v.source === "stripe"
                            ? "abonnement"
                            : "donné par un admin"}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => void onRevoke(v)}
                        className="shrink-0 text-sm text-red-500 underline"
                      >
                        Retirer
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </>
        )}
      </div>
    </Screen>
  );
}
