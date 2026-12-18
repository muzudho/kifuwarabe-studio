# Kifuwarabe Studio

An open-source editor for annotating and sharing game records in Chess, Go, Renju, and Shogi.

「だれでも棋譜わらべ」は、棋譜を再生しながら解説を書き、盤図付きで共有できるブラウザー用エディターです。HTML・CSS・JavaScript で動作し、ビルドやパッケージのインストールは不要です。

## ローカルで開く

Python 3 が入った環境で、リポジトリーのルートから静的ファイルを配信します。Windows では必要に応じて `python3` を `py` に置き換えてください。

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

[ゲーム一覧](http://127.0.0.1:8000/) または [将棋の編集画面](http://127.0.0.1:8000/shogi/?mode=editor) を開きます。静的サイトのサブディレクトリーにもそのまま配置できます。

## ディレクトリー

| ディレクトリー | 内容 |
| --- | --- |
| `chess/` | チェス、PGN の読み込み |
| `go/` | 囲碁、SGF の読み込み |
| `renju/` | 連珠、SGF の読み込み |
| `shared/` | 盤図、シークバー、編集画面、解説 Markdown、囲碁と連珠で共用する SGF 処理 |
| `shogi/` | 将棋、CSA の読み込み、駒の表示切り替え |

各ゲームは自分のディレクトリーと `shared/` だけで動作します。将棋だけ使う場合は `shogi/` と `shared/` を残し、`chess/`、`go/`、`renju/` を取り除けます。トップのゲーム一覧には配信中のゲームだけ表示します。

## 解説を共有する

エディターから解説 Markdown を保存し、棋譜と一緒に静的サイトに置きます。棋譜と解説の URL を閲覧用ページの `kifu` と `commentary` に渡してください。`teme` を指定すると最初に表示する手数を選べます。相対 URL は閲覧用ページを基準に解決します。別オリジンのファイルは配信元の CORS 設定が必要です。

```text
./shogi/?kifu=./example.csa&commentary=./example.md&teme=1
```

### SGF による研究ステップ

囲碁・連珠では、着手 (`B`・`W`) を含まず、複数の配置や注釈のノードを持つ SGF を研究ステップとして再生できます。標準 SGF の `AB`・`AW`・`AE` で盤上の石を追加・除去し、`N` で各ステップに名前を付けます。配置は前のノードから引き継がれます。`LB`（ラベル）、`SQ`（正方形）、囲碁の `TB`・`TW`（地の印）は、そのノードの盤図に表示されます。

```sgf
(;GM[1]FF[4]SZ[9]N[候補を探す]AB[aa][ab]LB[bb:1]SQ[bb]
;N[配置を変える]AW[bb]AE[ab])
```

画面のステップ番号は１から始まります。URL の `teme` と解説 Markdown の `game:` は従来どおり０から始まる局面インデックスです。例えば `teme=1` はステップ2を表示します。

## 既存のサイトに組み込む

[Releases](https://github.com/muzudho/kifuwarabe-studio/releases) から使うバージョンの Source code (zip) をダウンロードして、静的ホストに解凍します。

サイト独自の HTML を使う場合は、ゲーム別の `index.html` と同じ表示用要素を用意し、そのゲームの `config.js` と `shared/studio.js` を読み込んで `mountStudio(gameOptions)` を呼びます。サイト独自の棋譜や解説を例に使う場合は、`example` に `{ kifu, commentary, teme }` を渡せます。埋め込みの初期データを渡す場合は `sample` に `{ record, notes }` を指定します。

記事に盤図を直接組み込む場合も、ゲーム別の `config.js` にある `parseRecord` と、`shared/commentary-board.js` などの盤図コンポーネントを同じ配布版から利用できます。

## ライセンス

本体は [MIT ライセンス](LICENSE) です。同梱の [markdown-it と依存ライブラリー](shared/vendor/markdown-it.LICENSE.txt)、[chess.js](chess/vendor/chess-1.4.0-LICENSE.txt)、[Peggy](chess/vendor/peggy-4.2.0-LICENSE.txt) には各ファイルに記載した条件が適用されます。利用者が書いた解説の公開条件は著者が選べます。

各ゲームの `img/title.png` は CC BY 4.0 です。クレジット表記は muzudho（AI-assisted）。再利用時の表記例は [チェス](chess/img/ATTRIBUTION.html)、[囲碁](go/img/ATTRIBUTION.html)、[連珠](renju/img/ATTRIBUTION.html)、[将棋](shogi/img/ATTRIBUTION.html) の各クレジットページにあります。

[ワラベンチャー](https://warabenture.com/) の棋譜・解説エディターをベースにしています。
