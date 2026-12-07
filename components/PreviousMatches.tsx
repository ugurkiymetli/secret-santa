"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { ChevronDown, ChevronUp, History, Plus, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import { Button } from "@/components/ui/Button";
import { ConfirmationModal } from "@/components/ui/ConfirmationModal";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { PreviousMatch, User } from "./types";

interface PreviousMatchesProps {
  users: User[];
}

export function PreviousMatches({ users }: PreviousMatchesProps) {
  const participants = users
    .filter((user) => user.role === "USER")
    .sort((first, second) => first.name.localeCompare(second.name));
  const [previousMatches, setPreviousMatches] = useState<PreviousMatch[]>([]);
  const [label, setLabel] = useState("2025");
  const [giverId, setGiverId] = useState("");
  const [receiverId, setReceiverId] = useState("");
  const [saving, setSaving] = useState(false);
  const [showAutoMatches, setShowAutoMatches] = useState(false);
  const [autoMatchToDeleteId, setAutoMatchToDeleteId] = useState<
    string | null
  >(null);

  const manualMatches = previousMatches.filter(
    (match) => match.source === "MANUAL"
  );
  const autoMatches = previousMatches.filter(
    (match) => match.source === "EVENT"
  );

  const fetchPreviousMatches = useCallback(async () => {
    const response = await fetch("/api/admin/previous-matches");
    const data = await response.json();
    if (response.ok) setPreviousMatches(data.previousMatches);
  }, []);

  useEffect(() => {
    fetchPreviousMatches();
  }, [fetchPreviousMatches]);

  const addPreviousMatch = async (event: FormEvent) => {
    event.preventDefault();
    if (!giverId || !receiverId || giverId === receiverId) {
      toast.error("Hediye veren ve alan farklı kişiler olmalı.");
      return;
    }

    setSaving(true);
    const response = await fetch("/api/admin/previous-matches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ giverId, receiverId, label }),
    });
    const data = await response.json();
    setSaving(false);

    if (!response.ok) {
      toast.error(`Hata: ${data.error}`);
      return;
    }

    setGiverId("");
    setReceiverId("");
    await fetchPreviousMatches();
    toast.success("Önceki eşleşme kaydedildi.");
  };

  const deletePreviousMatch = async (id: string) => {
    const response = await fetch(`/api/admin/previous-matches?id=${id}`, {
      method: "DELETE",
    });

    if (!response.ok) {
      toast.error("Önceki eşleşme silinemedi.");
      return;
    }

    setPreviousMatches((matches) =>
      matches.filter((match) => match._id !== id)
    );
  };

  const handleConfirmDeleteAutoMatch = async () => {
    if (!autoMatchToDeleteId) return;
    await deletePreviousMatch(autoMatchToDeleteId);
    setAutoMatchToDeleteId(null);
  };

  return (
    <Card className="border-white/10 shadow-white/5">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <History className="w-5 h-5 text-white" />
          Önceki Eşleşmeler
        </CardTitle>
        <CardDescription>
          Kayıp yıllardaki eşleşmeleri yeni çekilişlerden hariç tut
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={addPreviousMatch} className="space-y-3">
          <Input
            aria-label="Yıl veya etkinlik"
            placeholder="Yıl veya etkinlik (örn. 2025)"
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            required
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              aria-label="Hediye veren"
              value={giverId}
              onChange={(event) => setGiverId(event.target.value)}
              className="h-10 min-w-0 rounded border border-white/10 bg-black/30 px-3 text-sm text-white"
              required
            >
              <option value="">Hediye veren</option>
              {participants.map((user) => (
                <option key={user._id} value={user._id}>
                  {user.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Hediye alan"
              value={receiverId}
              onChange={(event) => setReceiverId(event.target.value)}
              className="h-10 min-w-0 rounded border border-white/10 bg-black/30 px-3 text-sm text-white"
              required
            >
              <option value="">Hediye alan</option>
              {participants.map((user) => (
                <option key={user._id} value={user._id}>
                  {user.name}
                </option>
              ))}
            </select>
          </div>
          <Button type="submit" className="w-full" disabled={saving}>
            <Plus className="w-4 h-4 mr-2" />
            {saving ? "Kaydediliyor..." : "Eşleşme Ekle"}
          </Button>
        </form>

        <div className="max-h-56 space-y-2 overflow-y-auto">
          {manualMatches.length === 0 && (
            <p className="text-sm text-white/50">Kayıtlı eski eşleşme yok.</p>
          )}
          {manualMatches.map((match) => (
            <div
              key={match._id}
              className="flex items-center justify-between gap-2 rounded border border-white/10 bg-black/20 p-2"
            >
              <div className="min-w-0 text-sm">
                <span className="text-white/50">{match.label}: </span>
                <span className="text-white">
                  {match.giver?.name || "Silinmiş kullanıcı"}
                </span>
                <span className="text-white/50"> → </span>
                <span className="text-white">
                  {match.receiver?.name || "Silinmiş kullanıcı"}
                </span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 w-7 shrink-0 p-0 text-red-400 hover:bg-red-900/20 hover:text-red-300"
                onClick={() => deletePreviousMatch(match._id)}
                aria-label="Önceki eşleşmeyi sil"
              >
                <Trash2 className="w-3 h-3" />
              </Button>
            </div>
          ))}
        </div>

        <div className="border-t border-white/10 pt-3">
          <button
            type="button"
            onClick={() => setShowAutoMatches((prev) => !prev)}
            className="flex w-full items-center justify-between text-xs font-medium text-amber-300"
          >
            <span>
              ⚠️ Otomatik Kayıtlı Eşleşmeler ({autoMatches.length})
            </span>
            {showAutoMatches ? (
              <ChevronUp className="w-3 h-3" />
            ) : (
              <ChevronDown className="w-3 h-3" />
            )}
          </button>
          {showAutoMatches && (
            <>
              <p className="mt-2 text-xs text-white/50">
                Bu liste geçmiş çekiliş sonuçlarını (kim kime hediye aldı)
                gösterir. Bir kaydı silmek o çifti gelecekteki çekilişlerde
                tekrar eşleşebilir hale getirir.
              </p>
              <div className="mt-2 max-h-56 space-y-2 overflow-y-auto">
                {autoMatches.length === 0 && (
                  <p className="text-sm text-white/50">
                    Otomatik kayıtlı eşleşme yok.
                  </p>
                )}
                {autoMatches.map((match) => (
                  <div
                    key={match._id}
                    className="flex items-center justify-between gap-2 rounded border border-white/10 bg-black/20 p-2"
                  >
                    <div className="min-w-0 text-sm">
                      <span className="text-white/50">{match.label}: </span>
                      <span className="text-white">
                        {match.giver?.name || "Silinmiş kullanıcı"}
                      </span>
                      <span className="text-white/50"> → </span>
                      <span className="text-white">
                        {match.receiver?.name || "Silinmiş kullanıcı"}
                      </span>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 w-7 shrink-0 p-0 text-red-400 hover:bg-red-900/20 hover:text-red-300"
                      onClick={() => setAutoMatchToDeleteId(match._id)}
                      aria-label="Otomatik kayıtlı eşleşmeyi sil"
                    >
                      <Trash2 className="w-3 h-3" />
                    </Button>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </CardContent>

      <ConfirmationModal
        isOpen={!!autoMatchToDeleteId}
        onClose={() => setAutoMatchToDeleteId(null)}
        onConfirm={handleConfirmDeleteAutoMatch}
        title="Eşleşmeyi Sil"
        message="Bu kaydı silmek, bu iki kişinin gelecekteki bir çekilişte tekrar eşleşmesine izin verecektir. Devam etmek istiyor musunuz?"
        variant="danger"
        confirmText="Sil"
      />
    </Card>
  );
}

