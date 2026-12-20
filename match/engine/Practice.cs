using System.Runtime.InteropServices.JavaScript;
using System.Runtime.Versioning;
using System.Text.Json;
using System.Text.Json.Serialization;
using GoBoard = KifuwarabeGoPolypropylene.ThinkEngine.Board;
using ChessPosition = KifuwarabeChessBlik.Position;
using ChessMove = KifuwarabeChessBlik.Move;

namespace KifuwarabePractice;

internal sealed record Choice(string Id, int? From, int? To, string? Drop, string? Promotion);
internal sealed record GoScoreView(double Komi, double? Difference);
internal sealed record GameView(string Record, bool HumanTurn, string TurnName, string? Result, Choice[] Legal, GoScoreView? GoScore, RenjuOpeningView? RenjuOpening);
internal sealed record LifeGroup(int[] Stones, string Status);
internal sealed record LifeView(LifeGroup[] Groups, bool BudgetExhausted);

[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase)]
[JsonSerializable(typeof(GameView))]
[JsonSerializable(typeof(LifeView))]
internal partial class PracticeJsonContext : JsonSerializerContext { }

internal abstract class PracticeGame(bool humanFirst, string opponent)
{
    protected bool HumanFirst { get; set; } = humanFirst;
    protected bool Tactical => opponent is "tsumerandamushi" or "sukonbushi";
    protected bool Beginner => opponent is "warabemochi" or "sukonbushi";
    private string OpponentName => opponent switch {
        "tsumerandamushi" => "つめらんだむし", "sukonbushi" => "酢紺ぶし", "warabemochi" => "わらべもち", _ => "らんだむし"
    };
    protected readonly List<string> Moves = [];
    protected readonly Random Random = new();
    protected bool FirstTurn => Moves.Count % 2 == 0;
    protected string FirstName => HumanFirst ? "あなた" : OpponentName;
    protected string SecondName => HumanFirst ? OpponentName : "あなた";
    protected bool ComputerFirst => !HumanFirst;
    protected const string RandomOptions = "random-move=true; RandomFallback=true";
    protected virtual bool HumanTurn => HumanFirst == FirstTurn;
    protected string? Result;
    protected abstract string Record { get; }
    protected virtual GoScoreView? GoScore => null;
    protected virtual RenjuOpeningView? RenjuOpening => null;
    protected abstract string TurnName { get; }
    protected abstract Choice[] LegalMoves();
    protected abstract void Apply(Choice choice);
    protected abstract bool WinningMove(Choice choice);
    protected abstract void ResignCurrent();
    private Choice[]? legal;
    private Choice[] Choices => Result is null ? legal ??= LegalMoves() : [];

    public GameView View() => new(Record, Result is null && HumanTurn, TurnName, Result, Choices, GoScore, RenjuOpening);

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
        Apply(SelectComputerMove(candidates));
        legal = null;
        return View();
    }

    protected virtual Choice SelectComputerMove(Choice[] candidates)
    {
        var wins = Tactical ? candidates.Where(WinningMove).ToArray() : [];
        var preferred = wins.Length != 0 ? wins : candidates;
        return preferred[Random.Next(preferred.Length)];
    }

    public GameView Resign()
    {
        if (Result is null && HumanTurn) ResignCurrent();
        legal = null;
        return View();
    }
}

internal sealed class GoGame(bool humanFirst, string opponent, int size) : PracticeGame(humanFirst, opponent)
{
    private readonly GoBoard board = new(size) { EnforceResearchMoveLimit = false };
    private readonly int size = size;
    private const double Komi = 7;
    private double? finalDifference;
    private string? resultCode;
    protected override GoScoreView GoScore => new(Komi, finalDifference);
    protected override string TurnName => FirstTurn ? "黒" : "白";
    private int Color => FirstTurn ? 1 : 2;
    protected override string Record => $"(;FF[4]GM[1]CA[UTF-8]SZ[{size}]RU[Chinese]KM[{Komi}]PB[{FirstName}]PW[{SecondName}]GC[EngineOptions v1 {(ComputerFirst ? "black" : "white")}: {RandomOptions}; ImmediateCaptureFirst={Tactical.ToString().ToLowerInvariant()}; AvoidUnmotivatedEdgeMoves={Beginner.ToString().ToLowerInvariant()}; AvoidFillingLivingSinglePointEyes={Beginner.ToString().ToLowerInvariant()}]" +
        (resultCode is null ? "" : $"RE[{resultCode}]") + string.Concat(Moves) + ")";

    protected override Choice[] LegalMoves() => Enumerable.Range(0, size * size).Where(p => board.PracticeCanPlay(Color, p))
        .Select(p => new Choice(p.ToString(), null, p, null, null)).Append(new Choice("pass", null, null, null, null)).ToArray();
    protected override bool WinningMove(Choice choice) => choice.To is int point && board.PracticeCaptures(Color, point);
    protected override Choice SelectComputerMove(Choice[] candidates)
    {
        if (!Beginner) return base.SelectComputerMove(candidates);
        var withoutEyes = board.FilterLivingSinglePointEyes(Color, candidates.Select(choice => choice.To).ToArray());
        var preferred = board.PreferNonEdgeMoves(Color, withoutEyes).ToHashSet();
        return base.SelectComputerMove(candidates.Where(choice => preferred.Contains(choice.To)).ToArray());
    }
    public LifeView Adjudicate()
    {
        var report = board.PracticeAdjudicate(TimeSpan.FromSeconds(3));
        return new LifeView(report.Groups.Select(group => new LifeGroup(group.Stones, group.StoneStatus)).ToArray(),
            report.BudgetExhausted);
    }
    protected override void Apply(Choice choice)
    {
        var color = Color;
        if (!board.Play(color, choice.To)) throw new InvalidOperationException("着手は合法ではありません。");
        Moves.Add($";{(color == 1 ? 'B' : 'W')}[{StoneCoordinate(choice.To, size)}]");
        if (!board.IsFinished) return;
        var score = board.Score(Komi);
        finalDifference = score.Difference;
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

internal sealed class ShogiGame(bool humanFirst, string opponent) : PracticeGame(humanFirst, opponent)
{
    private Position board = Position.Start();
    private string? end;
    private readonly List<(string Key, bool? Black, bool Check)> history = [(Position.Start().ResearchKey, null, false)];
    private static readonly string[] Csa = ["", "FU", "KY", "KE", "GI", "KI", "KA", "HI", "OU", "TO", "NY", "NK", "NG", "UM", "RY"];
    private static PieceKind Promote(PieceKind kind) => kind switch { PieceKind.Pawn => PieceKind.Tokin, PieceKind.Lance => PieceKind.PromotedLance, PieceKind.Knight => PieceKind.PromotedKnight, PieceKind.Silver => PieceKind.PromotedSilver, PieceKind.Bishop => PieceKind.Horse, PieceKind.Rook => PieceKind.Dragon, _ => kind };
    private static string Square(int p) => $"{9-p%9}{1+p/9}";
    protected override string TurnName => FirstTurn ? "先手" : "後手";
    protected override string Record => $"V2.2\nN+{FirstName}\nN-{SecondName}\n'EngineOptions v1 {(ComputerFirst ? "sente" : "gote")}: {RandomOptions}; KeepCornerLances={Beginner.ToString().ToLowerInvariant()}; AdvanceCentralPawns={Beginner.ToString().ToLowerInvariant()}; AvoidImmediateCapture={Beginner.ToString().ToLowerInvariant()}; PreferCaptures={(Beginner ? (int)BeginnerMoveOptions.All.PreferCaptures : 0)}; PreferPromotions={Beginner.ToString().ToLowerInvariant()}; ImmediateMateFirstPass={Tactical.ToString().ToLowerInvariant()}\nPI\n+\n" + string.Join('\n', Moves) + "\n" + (end ?? "") + "\n";
    private Dictionary<string, Move> legal = [];
    protected override Choice[] LegalMoves()
    {
        legal = board.AllLegalMoves().ToDictionary(move => move.ToUsi());
        return legal.Select(entry => new Choice(entry.Key, entry.Value.Drop == PieceKind.Empty ? entry.Value.From : null,
            entry.Value.To, entry.Value.Drop == PieceKind.Empty ? null : Csa[(int)entry.Value.Drop], entry.Value.Promote ? "成る" : "")).ToArray();
    }
    protected override bool WinningMove(Choice choice)
    {
        return board.IsImmediateMate(legal[choice.Id]);
    }
    protected override Choice SelectComputerMove(Choice[] candidates)
    {
        var moves = board.PracticeCandidates(candidates.Select(choice => legal[choice.Id]).ToArray(),
            Beginner ? BeginnerMoveOptions.All : default, Tactical);
        var selected = moves[Random.Next(moves.Length)].ToUsi();
        return candidates.First(choice => choice.Id == selected);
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

internal sealed class ChessGame : PracticeGame
{
    private ChessPosition board;
    private readonly string initialHeaders;
    public ChessGame(bool humanFirst, string opponent, string variant, int position) : base(humanFirst,opponent)
    {
        board = variant switch
        {
            "standard" => new ChessPosition(),
            "chess960" => ChessPosition.Start960(position),
            _ => throw new ArgumentException("チェスの対局ルールが不明です。")
        };
        initialHeaders = board.Chess960 ? $"[Variant \"Chess960\"]\n[SetUp \"1\"]\n[FEN \"{board.Fen()}\"]\n" : "";
        repetitions[board.Key] = 1;
    }
    private ChessPosition? previousBoard;
    private readonly Dictionary<string, int> repetitions = new();
    private readonly Dictionary<string, ChessMove> legal = [];
    private string resultCode = "*";
    protected override string TurnName => FirstTurn ? "白" : "黒";
    protected override string Record => $"[Event \"練習対局\"]\n[Site \"Warabenture\"]\n[Date \"????.??.??\"]\n[Round \"?\"]\n[White \"{FirstName}\"]\n[Black \"{SecondName}\"]\n{initialHeaders}[{(ComputerFirst ? "WhiteEngineOptions" : "BlackEngineOptions")} \"{RandomOptions}; ImmediateMateFirstPass={Tactical.ToString().ToLowerInvariant()}; EvadeNewlyAttackedUndefendedPiece={Beginner.ToString().ToLowerInvariant()}\"]\n[Result \"{resultCode}\"]\n\n" +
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
    protected override Choice SelectComputerMove(Choice[] candidates)
    {
        if (Tactical)
        {
            var wins = candidates.Where(WinningMove).ToArray();
            if (wins.Length > 0) return wins[Random.Next(wins.Length)];
        }
        if (Beginner)
        {
            var escapes = KifuwarabeChessBlik.BeginnerEscape.FindEscapes(board, previousBoard,
                candidates.Select(choice => legal[choice.Id])).ToHashSet();
            var preferred = candidates.Where(choice => escapes.Contains(legal[choice.Id])).ToArray();
            if (preferred.Length > 0) return preferred[Random.Next(preferred.Length)];
        }
        return candidates[Random.Next(candidates.Length)];
    }
    protected override void Apply(Choice choice)
    {
        var move = legal[choice.Id];
        var next = board.Play(move);
        Moves.Add(board.Notation(move, legal.Values.ToArray(), next));
        previousBoard = board;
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
    public static string Start(string rules, string opponent, bool humanFirst, int size) =>
        StartWithOpening(rules, opponent, humanFirst, size, "free", "D1");

    [JSExport]
    public static string StartWithOpening(string rules, string opponent, bool humanFirst, int size, string opening, string pattern) =>
        StartWithVariant(rules, opponent, humanFirst, size, opening, pattern, "standard", 518);

    [JSExport]
    public static string StartWithVariant(string rules, string opponent, bool humanFirst, int size, string opening, string pattern, string variant, int position)
    {
        if (opponent is not ("randamushi" or "warabemochi" or "sukonbushi" or "tsumerandamushi")) throw new ArgumentException("対局相手が不明です。");
        game = rules switch {
            "go" when size is 9 or 13 or 19 => new GoGame(humanFirst, opponent, size),
            "shogi" => new ShogiGame(humanFirst, opponent),
            "renju" => new RenjuGame(humanFirst, opponent, opening, pattern),
            "chess" => new ChessGame(humanFirst, opponent, variant, position),
            _ => throw new ArgumentException("ゲームまたは盤の大きさが不明です。")
        };
        return Encode(Current.View());
    }

    [JSExport] public static string Play(string id) => Encode(Current.Play(id));
    [JSExport] public static string Think() => Encode(Current.Think());
    [JSExport] public static string Resign() => Encode(Current.Resign());
    [JSExport]
    public static string Adjudicate() => Current is GoGame go
        ? JsonSerializer.Serialize(go.Adjudicate(), PracticeJsonContext.Default.LifeView)
        : throw new InvalidOperationException("囲碁の対局で死活判定を使用できます。");
}
