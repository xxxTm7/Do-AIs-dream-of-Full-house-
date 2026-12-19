// Emscripten が出力した ES モジュールの型（中身は src/ai/miai/host.ts の MikiriModule で扱う）
declare const factory: () => Promise<unknown>;
export default factory;
