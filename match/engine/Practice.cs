using System.Runtime.InteropServices.JavaScript;
using System.Runtime.Versioning;
using System.Text.Json;
using System.Text.Json.Serialization;
using GoBoard = KifuwarabeGoPolypropylene.ThinkEngine.Board;
using ChessPosition = KifuwarabeChessBlik.Position;
using ChessMove = KifuwarabeChessBlik.Move;
using RenjuPosition = OasisRenju.Rules.Position;
using RenjuMove = OasisRenju.Rules.Move;

namespace KifuwarabePractice;

internal sealed record Choice(string Id, int? From, int? To, string? Drop, string? Promotion);
internal sealed record GameView(string Record, bool HumanTurn, string TurnName, string? Result, Choice[] Legal);

[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase)]
[JsonSerializable(typeof(GameView))]
internal partial class PracticeJsonContext : JsonSerializerContext { }

internal abstract class PracticeGame(bool humanFirst, bool tactical)
{
    protected readonly bool Tactical = tactical;
    protected readonly List<string> Moves = [];
    protected readonly Random Random = new();
    protected bool FirstTurn => Moves.Count % 2 == 0;
    protected string FirstName => humanFirst ? "あなた" : Tactical ? "酢紺ぶし" : "わらべもち";
    protected string SecondName => humanFirst ? Tactical ? "酢紺ぶし" : "わらべもち" : "あなた";
    protected bool HumanTurn => humanFirst == FirstTurn;
    protected string? Result;
    protected abstract string Record { get; }
    protected abstract string TurnName { get; }
    protected abstract Choice[] LegalMoves();
    protected abstract void Apply(Choice choice);
    protected abstract bool WinningMove(Choice choice);
    protected abstract void ResignCurrent();
    private Choice[]? legal;
    private Choice[] Choices => Result is null ? legal ??= LegalMoves() : [];

    public GameView View() => new(Record, Result is null && HumanTurn, TurnName, Result, Choices);

    public GameView Play(string id)
    {
        if (!HumanTurn || Result is not null) throw new InvalidOperationException("現在は着手できません。");
        var choice = Choices.FirstOrDefault(move => move.Id == id) ?? throw new InvalidOperationException("その着手はできません。");
        Apply(choice);
        legal = null;
        return View();
    }

    public GameView Think()
    {
        if (HumanTurn || Result is not null) return View();
        var candidates = Choices;
        if (candidates.Length == 0) throw new InvalidOperationException("合法手がありません。");
        var wins = Tactical ? candidates.Where(WinningMove).ToArray() : [];
        var chosen = wins.Length != 0 ? wins : candidates;
        Apply(chosen[Random.Next(chosen.Length)]);
        legal = null;
        return View();
    }

    public GameView Resign()
    {
        if (Result is null && HumanTurn) ResignCurrent();
        legal = null;
        return View();
    }
}

internal sealed class GoGame(bool humanFirst, bool tactical, int size) : PracticeGame(humanFirst, tactical)
{
    private readonly GoBoard board = new(size) { EnforceResearchMoveLimit = false };
    private readonly int size = size;
    private string? resultCode;
    protected override string TurnName => FirstTurn ? "黒" : "白";
    private int Color => FirstTurn ? 1 : 2;
    protected override string Record => $"(;FF[4]GM[1]CA[UTF-8]SZ[{size}]RU[Chinese]KM[7]PB[{FirstName}]PW[{SecondName}]" +
        (resultCode is null ? "" : $"RE[{resultCode}]") + string.Concat(Moves) + ")";

    protected override Choice[] LegalMoves() => Enumerable.Range(0, size * size).Where(p => board.PracticeCanPlay(Color, p))
        .Select(p => new Choice(p.ToString(), null, p, null, null)).Append(new Choice("pass", null, null, null, null)).ToArray();
    protected override bool WinningMove(Choice choice) => choice.To is int point && board.PracticeCaptures(Color, point);
    protected override void Apply(Choice choice)
    {
        var color = Color;
        if (!board.Play(color, choice.To)) throw new InvalidOperationException("着手は合法ではありません。");
        Moves.Add($";{(color == 1 ? 'B' : 'W')}[{StoneCoordinate(choice.To, size)}]");
        if (!board.IsFinished) return;
        var score = board.Score(7);
        resultCode = score.Result;
        Result = score.Difference == 0 ? "引き分け" : $"{(score.Difference > 0 ? "黒" : "白")}{Math.Abs(score.Difference)}点勝ち";
    }
    protected override void ResignCurrent()
    {
        resultCode = FirstTurn ? "W+R" : "B+R";
        Result = FirstTurn ? "白勝ち（投了）" : "黒勝ち（投了）";
    }
    internal static string StoneCoordinate(int? point, int size) => point is int p ? $"{(char)('a'+p%size)}{(char)('a'+p/size)}" : "";
}

internal sealed class RenjuGame(bool humanFirst, bool tactical) : PracticeGame(humanFirst, tactical)
{
    private readonly RenjuPosition board = new();
    private string? resultCode;
    protected override string TurnName => FirstTurn ? "黒" : "白";
    protected override string Record => $"(;FF[4]GM[4]CA[UTF-8]SZ[15]RU[renju-centre-first-v1]PB[{FirstName}]PW[{SecondName}]" +
        (resultCode is null ? "" : $"RE[{resultCode}]") + string.Concat(Moves) + ")";
    private static RenjuMove AsMove(Choice choice) => choice.To is int p ? new(p % 15, p / 15) : RenjuMove.Pass;
    protected override Choice[] LegalMoves()
    {
        var legal = Enumerable.Range(0, 225).Where(p => board.Examine(new(p % 15, p / 15)).Legal)
            .Select(p => new Choice(p.ToString(), null, p, null, null));
        return (board.Examine(RenjuMove.Pass).Legal ? legal.Append(new Choice("pass", null, null, null, null)) : legal).ToArray();
    }
    protected override bool WinningMove(Choice choice) => board.Examine(AsMove(choice)).Wins;
    protected override void Apply(Choice choice)
    {
        bool black = FirstTurn;
        if (!board.Play(AsMove(choice)).Legal) throw new InvalidOperationException("着手は合法ではありません。");
        Moves.Add($";{(black ? 'B' : 'W')}[{GoGame.StoneCoordinate(choice.To, 15)}]");
        if (board.Result is null) return;
        (resultCode, Result) = board.Result switch { "black-win" => ("B+", "黒勝ち"), "white-win" => ("W+", "白勝ち"), _ => ("0", "引き分け") };
    }
    protected override void ResignCurrent()
    {
        resultCode = FirstTurn ? "W+R" : "B+R";
        Result = FirstTurn ? "白勝ち（投了）" : "黒勝ち（投了）";
    }
}

internal sealed class ShogiGame(bool humanFirst, bool tactical) : PracticeGame(humanFirst, tactical)
{
    private Position board = Position.Start();
    private string? end;
    private readonly List<(string Key, bool? Black, bool Check)> history = [(Position.Start().ResearchKey, null, false)];
    private static readonly string[] Csa = ["", "FU", "KY", "KE", "GI", "KI", "KA", "HI", "OU", "TO", "NY", "NK", "NG", "UM", "RY"];
    private static PieceKind Promote(PieceKind kind) => kind switch { PieceKind.Pawn => PieceKind.Tokin, PieceKind.Lance => PieceKind.PromotedLance, PieceKind.Knight => PieceKind.PromotedKnight, PieceKind.Silver => PieceKind.PromotedSilver, PieceKind.Bishop => PieceKind.Horse, PieceKind.Rook => PieceKind.Dragon, _ => kind };
    private static string Square(int p) => $"{9-p%9}{1+p/9}";
    protected override string TurnName => FirstTurn ? "先手" : "後手";
    protected override string Record => $"V2.2\nN+{FirstName}\nN-{SecondName}\nPI\n+\n" + string.Join('\n', Moves) + "\n" + (end ?? "") + "\n";
    private Dictionary<string, Move> legal = [];
    protected override Choice[] LegalMoves()
    {
        legal = board.AllLegalMoves().ToDictionary(move => move.ToUsi());
        return legal.Select(entry => new Choice(entry.Key, entry.Value.Drop == PieceKind.Empty ? entry.Value.From : null,
            entry.Value.To, entry.Value.Drop == PieceKind.Empty ? null : Csa[(int)entry.Value.Drop], entry.Value.Promote ? "成る" : "")).ToArray();
    }
    protected override bool WinningMove(Choice choice)
    {
        var after = board.After(legal[choice.Id]);
        return after.ResearchInCheck && !after.AllLegalMoves().Any();
    }
    protected override void Apply(Choice choice)
    {
        var move = legal[choice.Id];
        var kind = move.Drop != PieceKind.Empty ? move.Drop : (PieceKind)Math.Abs(int.Parse(board.ResearchKey.Split(':')[1].Split(',')[move.From]));
        if (move.Promote) kind = Promote(kind);
        bool black = FirstTurn;
        Moves.Add((black ? "+" : "-") + (move.Drop != PieceKind.Empty ? "00" : Square(move.From)) + Square(move.To) + Csa[(int)kind]);
        board = board.After(move);
        history.Add((board.ResearchKey, black, board.ResearchInCheck));
        if (!board.AllLegalMoves().Any()) { end = "%TSUMI"; Result = black ? "先手勝ち" : "後手勝ち"; return; }
        var repeated = history.Select((item, index) => (item, index)).Where(entry => entry.item.Key == board.ResearchKey).Select(entry => entry.index).ToArray();
        if (repeated.Length < 4) return;
        var cycle = history.Skip(repeated[^4] + 1).ToArray();
        bool continuousBlack = cycle.Where(item => item.Black == true).All(item => item.Check);
        bool continuousWhite = cycle.Where(item => item.Black == false).All(item => item.Check);
        if (continuousBlack != continuousWhite) {
            end = continuousBlack ? "%+ILLEGAL_ACTION" : "%-ILLEGAL_ACTION";
            Result = continuousBlack ? "先手反則負け（連続王手）" : "後手反則負け（連続王手）";
        } else { end = "%SENNICHITE"; Result = "千日手"; }
    }
    protected override void ResignCurrent() { end = "%TORYO"; Result = FirstTurn ? "後手勝ち（投了）" : "先手勝ち（投了）"; }
}

internal sealed class ChessGame(bool humanFirst, bool tactical) : PracticeGame(humanFirst, tactical)
{
    private ChessPosition board = new();
    private readonly Dictionary<string, int> repetitions = new() { [new ChessPosition().Key] = 1 };
    private readonly Dictionary<string, ChessMove> legal = [];
    private string resultCode = "*";
    protected override string TurnName => FirstTurn ? "白" : "黒";
    protected override string Record => $"[Event \"練習対局\"]\n[Site \"Warabenture\"]\n[Date \"????.??.??\"]\n[Round \"?\"]\n[White \"{FirstName}\"]\n[Black \"{SecondName}\"]\n[Result \"{resultCode}\"]\n\n" +
        string.Join(' ', Moves.Select((move, index) => index % 2 == 0 ? $"{index/2+1}. {move}" : move)) + " " + resultCode;
    protected override Choice[] LegalMoves()
    {
        legal.Clear();
        foreach (var move in board.Legal()) legal.Add(ChessMove.Square(move.From) + ChessMove.Square(move.To) + (move.Promotion == ' ' ? "" : char.ToLowerInvariant(move.Promotion)), move);
        return legal.Select(entry => new Choice(entry.Key, entry.Value.From, entry.Value.To, null, entry.Value.Promotion == ' ' ? "" : entry.Value.Promotion.ToString())).ToArray();
    }
    protected override bool WinningMove(Choice choice)
    {
        var after = board.Play(legal[choice.Id]);
        return after.Check && !after.Legal().Any();
    }
    protected override void Apply(Choice choice)
    {
        var move = legal[choice.Id];
        var next = board.Play(move);
        Moves.Add(board.Notation(move, legal.Values.ToArray(), next));
        board = next;
        if (!board.Legal().Any()) {
            if (board.Check) { resultCode = board.White ? "0-1" : "1-0"; Result = board.White ? "黒勝ち（チェックメイト）" : "白勝ち（チェックメイト）"; }
            else { resultCode = "1/2-1/2"; Result = "引き分け（ステイルメイト）"; }
            return;
        }
        repetitions[board.Key] = repetitions.GetValueOrDefault(board.Key) + 1;
        if (board.BareMaterial || board.Quiet >= 100 || repetitions[board.Key] >= 3) {
            resultCode = "1/2-1/2"; Result = "引き分け";
        }
    }
    protected override void ResignCurrent() { resultCode = FirstTurn ? "0-1" : "1-0"; Result = FirstTurn ? "黒勝ち（投了）" : "白勝ち（投了）"; }
}

[SupportedOSPlatform("browser")]
public static partial class PracticeApi
{
    private static PracticeGame? game;
    private static PracticeGame Current => game ?? throw new InvalidOperationException("対局を開始してください。");
    private static string Encode(GameView view) => JsonSerializer.Serialize(view, PracticeJsonContext.Default.GameView);

    [JSExport]
    public static string Start(string rules, string opponent, bool humanFirst, int size)
    {
        bool tactical = opponent == "sukonbushi";
        if (!tactical && opponent != "warabemochi") throw new ArgumentException("対局相手が不明です。");
        game = rules switch {
            "go" when size is 9 or 13 or 19 => new GoGame(humanFirst, tactical, size),
            "shogi" => new ShogiGame(humanFirst, tactical),
            "renju" => new RenjuGame(humanFirst, tactical),
            "chess" => new ChessGame(humanFirst, tactical),
            _ => throw new ArgumentException("ゲームまたは盤の大きさが不明です。")
        };
        return Encode(Current.View());
    }

    [JSExport] public static string Play(string id) => Encode(Current.Play(id));
    [JSExport] public static string Think() => Encode(Current.Think());
    [JSExport] public static string Resign() => Encode(Current.Resign());
}
