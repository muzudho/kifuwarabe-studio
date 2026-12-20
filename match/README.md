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

らんだむしは純粋なランダムムーブ、わらべもち（将棋）はメープル本体の KeepCornerLances、AdvanceCentralPawns、AvoidImmediateCapture、PreferPromotions を有効にし、PreferCaptures=2（駒損になる交換を避ける）に設定して候補から選びます。つめらんだむしはランダムムーブと一手勝ちを組み合わせ、酢紺ぶし（将棋）はわらべもちの５作戦に一手詰め優先を加えます。棋譜には実行時の作戦オプションを記録します。囲碁では一手で相手石を取る手を優先します。最小限の練習用方策を既存エンジンのルール実装上で実行します。

4ゲームすべてで4キャラクターを選べます。囲碁のわらべもちは AvoidUnmotivatedEdgeMoves と AvoidFillingLivingSinglePointEyes を有効にし、酢紺ぶしはさらに一手で取れる石を優先します。連珠のわらべもちは BlockOpponentFour と BlockOpponentOpenThree で相手の四・三を防ぎ、酢紺ぶしはさらに一手勝ちを優先します。チェスのわらべもちは EvadeNewlyAttackedUndefendedPiece で相手の直前の手が作ったタダ取りの狙いから駒を逃がし、酢紺ぶしはさらに一手詰めを優先します。

## ロビーの共有URL

ロビーで選んだ条件はURLに反映されます。例: `/match/?v=1&game=go&opponent=3&side=second&size=13`。

- `v` はクエリー形式のバージョン番号。形式に互換性がない変更では番号を上げます。
- `game` はゲーム名（`go`、`shogi`、`renju`、`chess`）。対局ページではパスがゲーム名を決めます。
- `opponent` はキャラクターの固定ID（1=らんだむし、2=つめらんだむし、3=わらべもち、4=酢紺ぶし）。
- `side` は自分の手番（`first` または `second`）。
- `size` は囲碁のみ（9、13、19）。

今の形式では、従来のキャラクター内部分類名を指定するURLも読み込めます。未知の形式バージョンからの対局開始はロビーで設定し直せます。

## 連珠の開局規定

ロビーで自由打ち（初手天元）、タラグチ10（五珠交替打ち）、珠型指定練習から選べます。従来のURLは自由打ちとして読み込みます。

- `opening=free`、`opening=taraguchi10`、`opening=preset`
- `opening=preset` のときは `pattern=D1` ～ `D13` または `I1` ～ `I13` を指定します。

タラグチ10では黒白交替、着手範囲、黒5候補10か所の対称形除外、白による候補選択をC#で管理します。キャラクターは開局中の選択を合法な候補からランダムに行います。確定した着手はSGFに、開局中の交替と候補提示はSGFのGCに記録します。

- [国際連珠連盟のタラグチ10規定](https://www.renju.net/rule/25/)
- [日本連珠社の基本珠型早見表](https://renjusha.net/words/posts/基本珠型/)


## チェス960

チェスの対局ルールは `variant=standard` または `variant=chess960` で指定します。Chess960では、`position=0` ～ `959` がScharnagl番号を表します。番号が省略された場合は初期配置をランダムに選び、共有URLにその番号を書きます。ロビーのシャッフルで別の配置を選べます。もう一局は同じ番号で再開します。

キャスリングはキング、対象のルークの順にクリックします。PGNにVariant、SetUp、Shredder-FENを保存し、通常チェスのPGNもChess960のPGNも既存の盤図で再生できます。Chess960のキャスリングでキングとルークが入れ替わる場合や片方だけが動く場合もC#で合法性を判定します。
## イラスト

同梱されている対局相手のキャラクター画像の制作・クレジット表記は muzudho（AI-assisted）です。各ゲームの見出しイラストのCC BY 4.0 クレジットはルートのREADMEを参照してください。
