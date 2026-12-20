# 練習対局

ブラウザーで囲碁・将棋・連珠・チェスを遊ぶための対局用ページです。既存の shared/commentary-board.js とゲーム別の棋譜パーサーを共用します。

## 動作確認

ビルド済みの WebAssembly と .NET ランタイムを _framework/ に収録しています。リポジトリーのルートから静的 HTTP サーバーを起動すると /match/ から遊べます。

この初版は各エンジンの2026年12月20日のローカル作業ツリーからビルドしています。将棋・囲碁には各リポジトリーで開発中の変更を含みます。

## 再ビルド

.NET 11 SDK と wasm-tools が必要です。以下の各エンジンのチェックアウトをこのリポジトリーと同じ親ディレクトリーに置きます。別の場所の場合は公開時に -p:EngineRoot=... を指定してください。

- KifuwarabeGoPolypropylene
- KifuwarabeShogiMaple
- OasisRenju
- KifuwarabeChessBlik

PowerShell でこの match ディレクトリーから実行します。

    dotnet workload install wasm-tools
    dotnet publish engine/Practice.Engine.csproj -c Release
    Copy-Item -Path engine/bin/Release/net11.0/publish/wwwroot/_framework -Destination . -Recurse -Force

.NET ランタイムの LICENSE.TXT と THIRD-PARTY-NOTICES.TXT もランタイムパックから _framework に添付してください。リポジトリーのルートから HTTP サーバーを起動し、/match/ を開いてください。

わらべもちの方策はランダムムーブ、酢紺ぶしは一手勝ちを優先する方策です。囲碁では一手で相手石を取る手を優先します。最小限の練習用方策を既存エンジンのルール実装上で実行します。
