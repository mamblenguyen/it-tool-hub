# 365 Word Quest — Campaign spec

Chiến dịch nguyên bản: **3 Book × 10 Chapter = 30 chương, 143 trận** (62 trận thường, 34 tinh anh, 30 boss, 17 rương báu) → **126 trận chiến đấu chơi được**. Dữ liệu: `src/modules/word-quest/data/campaign.ts`. Thứ tự và số màn là thiết kế riêng, không mô phỏng trò chơi nào khác.

- Mở khoá: chương 1 mở sẵn; chương N mở khi chương N−1 hoàn thành (mọi trận + rương); trong chương, trận K mở khi trận K−1 đã qua.
- Mỗi chương kết thúc bằng một boss có danh hiệu riêng; boss dùng 3 phase của loại quái đó (phase khác nhau giữa các loại).
- Cấp quái theo chương: `1 + round((chương − 1) × 1.1)`; trận thứ 3 trở đi +1; tinh anh và boss +1.
- Luật đặc biệt: Nhiều / ít nguyên âm, bắt đầu với ô khoá / ô nhiễm độc / một viên ngọc, quái tự hồi máu, quái hung hãn (+20% công), từ dài +20%, nhiều chữ hiếm.

## Book I — The Enchanted Realm

| # | Chương | Chủ đề | Trận (loại@cấp) | Luật | Vật phẩm |
|---|---|---|---|---|---|
| 1 | Whispering Glade | Magical Forest | slime@1, slime@1, goblin@2, **Boss Gelatinous Monarch** (slime@2) | Nhiều nguyên âm | Oak Quill |
| 2 | Thornwood Path | Magical Forest | goblin@2, slime@2, Rương, Elite goblin@3, **Thornfang the Raider** (goblin@3) | — | Leather Cover (rương) |
| 3 | Dusty Stacks | Ancient Library | slime@3, golem@3, witch@4, **Shelfwarden Golem** (golem@4) | — | Dewdrop Charm |
| 4 | Index of Echoes | Ancient Library | witch@4, golem@4, Rương, Elite witch@5, **Mistress of Margins** (witch@5) | Ô nhiễm độc | Vowel Bell (rương) |
| 5 | Glimmering Hollow | Crystal Valley | golem@5, icebeast@5, Elite mimic@6, **Geode Colossus** (golem@6) | Chữ hiếm | Scholar's Lens |
| 6 | Prism Falls | Crystal Valley | icebeast@7, mimic@7, Rương, Elite icebeast@8, **The Prism Hoarder** (mimic@8) | Có ngọc | Ember Glove (rương) |
| 7 | Sunken Shrine | Forgotten Temple | witch@8, guardian@8, Rương, Elite golem@9, **Rootbound Sentinel** (guardian@9) | Quái hồi máu | (thuốc) |
| 8 | Hall of Idols | Forgotten Temple | mimic@9, guardian@9, Elite witch@10, **Idol of Many Teeth** (mimic@10) | — | Long Tale Bookmark |
| 9 | Moat of Mirrors | Enchanted Castle | goblin@10, witch@10, Rương, Elite icebeast@11, **Mirror Hexqueen** (witch@11) | Ít nguyên âm | Antidote Ring (rương) |
| 10 | Throne of Ink | Enchanted Castle | golem@11, goblin@11, Elite guardian@12, Elite witch@12, **The Ink Regent** (guardian@12) | Quái hung hãn | Gem Loupe |

## Book II — The Lost Kingdom

| # | Chương | Chủ đề | Trận | Luật | Vật phẩm |
|---|---|---|---|---|---|
| 11 | Dune Sea | Desert Kingdom | goblin@12, mimic@12, Rương, Elite goblin@13, **Sandscourge Warlord** (goblin@13) | Ít nguyên âm | (thuốc) · mở bán Alchemist Belt |
| 12 | Mirage Bazaar | Desert Kingdom | mimic@13, witch@13, Elite mimic@14, **Merchant of Maws** (mimic@14) | Chữ hiếm | Warden Mail |
| 13 | Broken Colonnade | Ancient Ruins | golem@14, goblin@14, Rương, Elite golem@15, **Pillar-Breaker** (golem@15) | Ô khoá | (thuốc) |
| 14 | Glyph Vault | Ancient Ruins | witch@15, golem@15, Rương, Elite witch@16, **Glyphweaver** (witch@16) | Ô nhiễm độc | Silver Tongue (rương) |
| 15 | Twisting Corridors | Dark Labyrinth | goblin@16, Elite mimic@17, witch@17, Elite guardian@17, **Minotree of the Maze** (guardian@17) | — | Hawk Feather |
| 16 | Minotaur's Library | Dark Labyrinth | golem@18, icebeast@18, Rương, Elite golem@19, **Rime Keeper** (icebeast@19) | Ô khoá, hung hãn | (thuốc) |
| 17 | Plague Gate | Cursed City | witch@19, shadowking@19, Rương, Elite witch@20, **Bishop of Blight** (witch@20) | Ô độc, ít nguyên âm | Vampiric Fang (rương) |
| 18 | Hollow Cathedral | Cursed City | shadowking@20, mimic@20, Elite shadowking@21, **The Hollow Bishop** (shadowking@21) | — | Thorn Binding |
| 19 | Crown Road | Lost Kingdom | goblin@21, guardian@21, Rương, Elite dragon@22, **Oathbreaker Treant** (guardian@22) | Quái hồi máu | (thuốc) |
| 20 | Throne of Dust | Lost Kingdom | shadowking@22, witch@22, Rương, Elite mimic@23, Elite shadowking@23, **The Dust King** (shadowking@23) | Hung hãn | First Light Sigil (rương) |

## Book III — The Final Prophecy

| # | Chương | Chủ đề | Trận | Luật | Vật phẩm |
|---|---|---|---|---|---|
| 21 | Frostbitten Steppe | Frozen World | icebeast@23 ×2, Rương, Elite icebeast@24, **Winter's Maw** (icebeast@24) | Ít nguyên âm | (thuốc) |
| 22 | Glacier Archive | Frozen World | golem@24, icebeast@24, Elite golem@25, **Permafrost Archivist** (golem@25) | Ô khoá | Rune of Clarity |
| 23 | Cloudspire Steps | Sky Kingdom | goblin@25, finalguardian@25, Rương, Elite witch@26, **Stormcaller Sibyl** (witch@26) | Nhiều nguyên âm, hung hãn | (thuốc) |
| 24 | Gale Court | Sky Kingdom | finalguardian@26, mimic@26, Elite finalguardian@27, **Herald of the Gale** (finalguardian@27) | Chữ hiếm | (thuốc) |
| 25 | Ashen Foothills | Dragon Territory | dragon@27, goblin@27, Rương, Elite dragon@28, **Cinderwing** (dragon@28) | Có ngọc | Lexicon Crown |
| 26 | Wyrm's Hoard | Dragon Territory | mimic@29, dragon@29, Elite mimic@30, Elite dragon@30, **The Ancient Hoardwyrm** (dragon@30) | Quái hồi máu | (thuốc) |
| 27 | Umbral Gate | Shadow Realm | shadowking@30, witch@30, Rương, Elite shadowking@31, **Gatekeeper of Night** (shadowking@31) | Ô nhiễm độc | Starfall Codex (rương) |
| 28 | Court of Whispers | Shadow Realm | shadowking@31, guardian@31, Elite witch@32, Elite shadowking@32, **The Shadow King** (shadowking@32) | Ít nguyên âm, hung hãn | (thuốc) |
| 29 | Sanctuary Approach | Final Sanctuary | finalguardian@32, dragon@32, Rương, Elite finalguardian@33, **Seraph Engine** (finalguardian@33) | Ô khoá | Dawnheart |
| 30 | The Last Page | Final Sanctuary | shadowking@33, dragon@33, Elite finalguardian@34, Elite shadowking@34, **The Final Guardian** (finalguardian@34) | Hung hãn, từ dài +20% | (thuốc) |

## Đối thủ (`data/enemies.ts`)

10 loại nguyên bản: Puddle Slime, Bramble Goblin, Stone Golem, Dark Witch, Frost Beast, Mimic, Grove Guardian, Ancient Dragon, Shadow King, Final Guardian. Mỗi loại: chỉ số gốc, 5–6 kỹ năng, AI thường, AI tinh anh (khác), 3 phase boss (tên, kỹ năng mở phase, hành vi, hệ số tấn công / phòng thủ riêng), kháng hệ, điểm yếu, miễn nhiễm, hình ảnh riêng.
