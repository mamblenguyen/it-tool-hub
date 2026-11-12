/**
 * Từ điển phát âm có sẵn: từ tiếng Anh → cách đọc kiểu Việt (giọng đọc tiếng Việt đọc đúng các âm tiết này).
 *
 * Mỗi dòng: `từ | cách đọc | sửa nhận dạng`
 * - Cột 1 có thể có nhiều cách viết, ngăn bằng dấu phẩy: `check-in, check in`.
 * - Cột 3 (không bắt buộc) dùng cho chiều ngược lại (giọng nói → văn bản): những cụm Whisper hay nghe ra khi người nói
 *   đọc từ đó. `*` = dùng luôn cột "cách đọc". Chỉ ghi cụm KHÔNG trùng từ tiếng Việt thật, nếu không sẽ sửa nhầm
 *   (vd. không ghi "phai" cho "file" vì "phai màu" là tiếng Việt). Cụm 1 âm tiết bị bỏ qua vì quá dễ trùng.
 * Từ viết HOA toàn bộ (API, IT, AI...) chỉ khớp khi viết hoa, để "ai", "ui" tiếng Việt không bị đọc nhầm; các từ khác khớp
 * không phân biệt hoa/thường.
 * Dấu gạch nối và khác biệt dấu thanh trong kết quả nhận dạng được bỏ qua khi so khớp.
 */
export const BUILTIN_LEXICON = `
email, e-mail | i meo | *, y meo, i mêu
mail | meo
meeting | mít tinh
deadline | đét lai | *, đẹt lai
team | tim
teamwork | tim guốc | *
leader | li đơ | *, lít đơ
manager | ma na giơ | *
project | prô dếch | *, pờ rô dếch
plan | pờ lan
report | ri pót | *
feedback | phít bách | *, phi bách, phít bác
ok, okay | ô kê
check | chéc
checklist | chéc lít | *
check-in, check in | chéc in | *
check-out, checkout | chéc ao | *
online | on lai | *
offline | óp lai | *
update | ắp đết | *, áp đết, ấp đết
upload | ắp lốt | *, áp lốt
download | đao lốt | *, dao lốt
file | phai
folder | phôn đơ | *
link | linh
share | se
web | guép
website | guép sai | *
app | áp
laptop | láp tóp | *
computer | com piu tơ | *
password | pát guốt | *, pass guốt
login, log in | lốc in | *, lóc in
logout, log out | lốc ao | *
account | ơ cao | *
admin | át min | *
user | giu dơ | *, du dơ
server | sơ vơ | *, xơ vơ
database | đây ta bết | *, đa ta bết
data | đa ta | *
backup | bách ắp | *, bác ắp
cloud | cờ lao | *
code | cốt
coder | cốt đơ | *
coding | cốt đinh | *
bug | bấc
fix | phích
test | tét
tester | tét tơ | *
deploy | đi ploi | *
release | ri lít | *
version | vơ sần | *, vơ sừn
frontend, front-end | phờ ron en | *
backend, back-end | bách en | *, bác en
fullstack, full-stack | phun sờ tác | *
developer | đi ve lốp pơ | *
dev | đép
design | đi zai | *, đi giai
designer | đi zai nơ | *
marketing | ma két tinh | *, mác két tinh
sale, sales | seo
target | ta ghét | *
budget | bát gét | *
invoice | in voi | *
order | o đơ | *
shipper | síp pơ | *
customer | cớt tơ mơ | *
support | sơ pót | *
service | sơ vít | *
voucher | vao chơ | *
discount | đít cao | *
booking | búc kinh | *
remote | ri mốt | *
part-time, part time | pát tham | *
full-time, full time | phun tham | *
freelancer | phri lan xơ | *
intern | in tơn | *
fresher | phờ re sơ | *
junior | giu ni ơ | *
senior | xi ni ơ | *
director | đai réc tơ | *
interview | in tơ viu | *
offer | óp phơ | *
office | óp phít | *
slide | sờ lai | *
template | tem pờ lết | *
copy | cóp pi | *
scan | sờ can | *
hello | hê lô | *
thank you | thanh kiu | *
sorry | so ri | *
wow | quao
happy | háp pi | *
weekend | uých en | *, guých en
smartphone | sờ mát phôn | *
tablet | táp lét | *
software | sóp ue | *
hardware | hát ue | *
token | tô cần | *, tâu cần
prompt | pờ rom | *
chatbot | chát bốt | *
chat | chát
dashboard | đát bọt | *, đát bót
workflow | guốc phờ lâu | *
sprint | sờ prin | *
scrum | sờ cram | *
agile | a giồ | *
standup, stand-up | sten đắp | *
review | ri viu | *
comment | com men | *, côm men
inbox | in bốc | *
spam | sờ pam | *
follow | pho lô | *
livestream | lai sờ trim | *, lai trim
video | vi đi ô
camera | ca mê ra
podcast | pót cát | *
event | i ven | *
workshop | guốc sóp | *
training | tren ninh | *
mentor | men to | *
onboarding | on bo đinh | *
outsource | ao sót | *
startup | sờ tát ắp | *
business | bít nít | *
brand | bren
branding | bren đinh | *
content | con ten | *, côn ten
domain | đô mên | *
hosting | hốt tinh | *
router | rao tơ | *
internet | in tơ nét
wifi, wi-fi | oai phai | *, quai phai
Bluetooth | blu tút | *
machine learning | mơ sin lơ ninh | *
deep learning | đíp lơ ninh | *
big data | bích đa ta | *
blockchain | bờ lóc chên | *
crypto | cờ ríp tô | *
Bitcoin | bít coi | *
Google | gu gồ | *, gu gơ
Facebook | phây búc | *, phê búc
Zalo | da lô | *, za lô
YouTube | du túp | *, diu túp
TikTok | tích tốc | *
Microsoft | mai crô sốp | *, mai cờ rô sốp
Windows | uyn đâu | *, guyn đâu
Excel | ếch xeo | *, ích xeo
PowerPoint | pao ơ poi | *
iPhone | ai phôn | *
iPad | ai pát | *
MacBook | mác búc | *
Android | an đờ roi | *
GitHub | gít hắp | *, ghít hắp
Git | gít
Docker | đốc cơ | *
Kubernetes | ku bơ nê tít | *
React | ri ác | *, ri ắc
Next.js | nếch giây ét | *
Node.js, NodeJS | nốt giây ét | *
JavaScript | gia va sờ críp | *, gia va scríp
TypeScript | tai sờ críp | *, tai scríp
Python | pai thơn | *, pai tơn
Java | gia va | *
Linux | li nắc | *
Jira | gia ra | *
Trello | tre lô | *
Figma | phích ma | *
Slack | sờ lác | *
Notion | nâu sần | *
Grab | gờ ráp | *
Shopee | sốp pi | *
ChatGPT | chát gi pi ti | *, chát gờ pê tê
OpenAI | âu pần ây ai | *
AI | ây ai | *, ê ai
API | ây pi ai | *, a pi ai
IT | ai ti | *
HR | ét chờ a | *
CEO | xi i âu | *, xi y âu
CTO | xi ti âu | *
CFO | xi ép âu | *
KPI | cây pi ai | *, ca pê i
OKR | ô cây a | *
UI | du ai | *, diu ai
UX | du ích | *, diu ích
QA | kiu ây | *
QC | kiu xi | *
PR | pi a | *
PM | pi em | *
CV | xi vi | *
PDF | pi đi ép | *
OTP | ô ti pi | *
QR | kiu a | *
OT | ô ti
PC | pi xi | *
CPU | xi pi du | *
GPU | gi pi du | *
SSD | ét ét đi | *
USB | du ét bi | *, diu ét bi
VPN | vi pi en | *
IP | ai pi | *
DNS | đi en ét | *
SQL | ét kiu eo | *
PHP | pi ét chờ pi | *
HTML | ét chờ ti em eo | *
CSS | xi ét ét | *
JSON | giây sơn | *
GB | gi ga bai | *
MB | mê ga bai | *
KB | ki lô bai | *
`;
