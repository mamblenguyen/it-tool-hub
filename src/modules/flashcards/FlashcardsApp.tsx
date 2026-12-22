"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Input, Label, Textarea } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { createSyncedStore } from "@/core/synced-store";
import { todayVN } from "@/modules/calculators/dates";
import { card } from "@/modules/calculators/ui";
import { cardCount, dueCards, mastered, MAX_CARDS, parseCards, parseLibrary, review, type Deck } from "./logic";

const store = createSyncedStore({ tool: "flashcards", key: "library", storageKey: "hub-flashcards" });
const newId = () => Math.random().toString(36).slice(2, 10);

export function FlashcardsApp({ userId, saved }: { userId: string; saved: string | null }) {
  const raw = useSyncExternalStore(store.subscribe, store.read, () => saved ?? "");
  const sync = useSyncExternalStore(store.subscribe, store.status, () => "idle" as const);
  useEffect(() => store.init(userId, saved), [userId, saved]);
  const lib = parseLibrary(raw || saved || "");
  const today = todayVN();

  const [openId, setOpenId] = useState("");
  const [name, setName] = useState("");
  const [bulk, setBulk] = useState("");
  const [message, setMessage] = useState("");
  const [queue, setQueue] = useState<string[] | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [removing, setRemoving] = useState(false);

  const deck = lib.decks.find((d) => d.id === openId) ?? null;
  const write = (decks: Deck[]) => store.write(JSON.stringify({ decks, updatedAt: new Date().toISOString() }));
  const patch = (next: Deck) => write(lib.decks.map((d) => (d.id === next.id ? next : d)));
  const close = () => {
    setOpenId("");
    setQueue(null);
    setMessage("");
    setRemoving(false);
  };

  const createDeck = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const next = { id: newId(), name: name.trim().slice(0, 80), cards: [] };
    write([...lib.decks, next]);
    setName("");
    setOpenId(next.id);
  };

  const addCards = () => {
    if (!deck) return;
    const parsed = parseCards(bulk);
    if (!parsed.length) return setMessage("Chưa đọc được thẻ nào. Mỗi dòng viết: mặt trước = mặt sau");
    const room = MAX_CARDS - cardCount(lib);
    if (parsed.length > room) return setMessage(`Chỉ còn chỗ cho ${Math.max(0, room)} thẻ (tối đa ${MAX_CARDS}).`);
    patch({ ...deck, cards: [...deck.cards, ...parsed.map((c) => ({ id: newId(), ...c, box: 0, due: "" }))] });
    setBulk("");
    setMessage(`Đã thêm ${parsed.length} thẻ.`);
  };

  const current = deck && queue ? deck.cards.find((c) => c.id === queue[0]) : undefined;
  const answer = (remembered: boolean) => {
    if (!deck || !current || !queue) return;
    patch({ ...deck, cards: deck.cards.map((c) => (c.id === current.id ? review(c, remembered, today) : c)) });
    // thẻ quên được hỏi lại ở cuối lượt
    setQueue(remembered ? queue.slice(1) : [...queue.slice(1), current.id]);
    setFlipped(false);
  };

  const offline = sync === "offline" && <p role="alert" className="text-sm text-destructive">Chưa lưu được lên tài khoản; dữ liệu đang giữ trên máy này.</p>;

  if (deck && queue) {
    return (
      <div className="mx-auto max-w-xl space-y-4 text-center">
        {offline}
        <div className="flex items-center justify-between text-sm">
          <Button type="button" variant="ghost" onClick={() => setQueue(null)}>← Dừng ôn</Button>
          <span className="text-muted-foreground">Còn {queue.length} thẻ</span>
        </div>
        {current ? (
          <>
            <button type="button" onClick={() => setFlipped(!flipped)} className={`${card} block min-h-56 w-full break-words text-2xl font-semibold`}>
              <span className="mb-3 block text-xs font-normal uppercase tracking-wider text-muted-foreground">{flipped ? "Mặt sau" : "Mặt trước · bấm để lật"}</span>
              {flipped ? current.back : current.front}
            </button>
            {flipped ? (
              <div className="grid grid-cols-2 gap-3">
                <Button type="button" variant="outline" onClick={() => answer(false)}>Chưa nhớ</Button>
                <Button type="button" onClick={() => answer(true)}>Đã nhớ</Button>
              </div>
            ) : (
              <Button type="button" onClick={() => setFlipped(true)}>Lật thẻ</Button>
            )}
          </>
        ) : (
          <p className={`${card} text-lg font-semibold`}>Xong lượt ôn hôm nay 🎉</p>
        )}
      </div>
    );
  }

  if (deck) {
    const due = dueCards(deck, today);
    return (
      <div className="space-y-4">
        {offline}
        <Button type="button" variant="ghost" onClick={close}>← Các bộ thẻ</Button>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="break-words text-xl font-bold">{deck.name}</h2>
          <Button type="button" disabled={!due.length} onClick={() => { setQueue(due.map((c) => c.id)); setFlipped(false); }}>
            {due.length ? `Ôn ${due.length} thẻ` : "Hôm nay đã ôn xong"}
          </Button>
        </div>
        <section className={`${card} space-y-2`}>
          <Label htmlFor="bulk">Thêm thẻ (mỗi dòng một thẻ: mặt trước = mặt sau)</Label>
          <Textarea id="bulk" rows={5} value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder={"apple = quả táo\nbanana = quả chuối"} />
          <Button type="button" variant="outline" onClick={addCards}>Thêm vào bộ</Button>
          {message && <p role="status" className="text-sm">{message}</p>}
        </section>
        <ul className="divide-y rounded-xl border bg-card text-sm">
          {deck.cards.map((c) => (
            <li key={c.id} className="flex items-center gap-3 px-3 py-2">
              <span className="min-w-0 flex-1 break-words font-medium">{c.front}</span>
              <span className="min-w-0 flex-1 break-words text-muted-foreground">{c.back}</span>
              <Button type="button" variant="ghost" size="sm" aria-label={`Xóa thẻ ${c.front}`} onClick={() => patch({ ...deck, cards: deck.cards.filter((x) => x.id !== c.id) })}>Xóa</Button>
            </li>
          ))}
        </ul>
        {removing ? (
          <Button type="button" variant="destructive" autoFocus onBlur={() => setRemoving(false)} onClick={() => { write(lib.decks.filter((d) => d.id !== deck.id)); close(); }}>
            Bấm lần nữa để xóa cả bộ {deck.cards.length} thẻ
          </Button>
        ) : (
          <Button type="button" variant="ghost" onClick={() => setRemoving(true)}>Xóa bộ thẻ</Button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {offline}
      <form onSubmit={createDeck} className={`${card} flex flex-wrap items-end gap-3`}>
        <div className="min-w-48 flex-1">
          <Label htmlFor="deck">Tên bộ thẻ mới</Label>
          <Input id="deck" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Từ vựng tiếng Anh, Luật giao thông…" />
        </div>
        <Button type="submit">Tạo bộ thẻ</Button>
      </form>
      {lib.decks.length === 0 ? (
        <p className="text-sm text-muted-foreground">Chưa có bộ thẻ nào. Tạo một bộ rồi dán danh sách từ cần nhớ vào.</p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-3">
          {lib.decks.map((d) => (
            <li key={d.id}>
              <button type="button" onClick={() => setOpenId(d.id)} className={`${card} block h-full w-full text-left hover:bg-muted`}>
                <span className="block break-words font-semibold">{d.name}</span>
                <span className="mt-1 block text-sm text-muted-foreground">{d.cards.length} thẻ · đã thuộc {mastered(d)} · cần ôn {dueCards(d, today).length}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
