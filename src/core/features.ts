/**
 * Tính năng bật/tắt theo nơi triển khai, chốt lúc build (next.config.ts). Dùng được ở client lẫn server.
 * Mặc định tắt trên Vercel: tin tổng hợp từ báo và game đấu online cần giấy phép khi mở công khai ở Việt Nam.
 * Muốn bật lại: đặt FEATURE_NEWS=1 hoặc FEATURE_ONLINE_GAMES=1 rồi deploy lại.
 */
export const NEWS_ENABLED = process.env.NEXT_PUBLIC_FEATURE_NEWS !== "0";
export const ONLINE_GAMES_ENABLED = process.env.NEXT_PUBLIC_FEATURE_ONLINE_GAMES !== "0";
