using RenjuPosition = OasisRenju.Rules.Position;
using RenjuMove = OasisRenju.Rules.Move;

using KifuwarabeRenjuSilicone;

namespace KifuwarabePractice;

internal sealed record RenjuOpeningView(string Phase, int MoveNumber, bool HumanBlack, string? Pattern, int[] Candidates);

internal sealed class RenjuGame : PracticeGame
{
    private static readonly (int X, int Y)[] Direct =
        [(0,-2),(1,-2),(2,-2),(1,-1),(2,-1),(1,0),(2,0),(0,1),(1,1),(2,1),(0,2),(1,2),(2,2)];
    private static readonly (int X, int Y)[] Indirect =
        [(2,-2),(2,-1),(2,0),(2,1),(2,2),(1,0),(1,1),(1,2),(0,1),(0,2),(-1,1),(-1,2),(-2,2)];
    private readonly RenjuPosition board = new();
    private readonly string opening;
    private readonly List<int> candidates = [];
    private readonly List<string> openingLog = [];
    private string phase;
    private string? resultCode;

    public RenjuGame(bool humanFirst, string opponent, string opening, string pattern) : base(humanFirst, opponent)
    {
        if (opening is not ("free" or "taraguchi10" or "preset")) throw new ArgumentException("開局規定が不明です。");
        this.opening = opening;
        phase = opening == "taraguchi10" ? "place" : "normal";
        if (opening == "preset")
        {
            if (pattern.Length < 2 || !int.TryParse(pattern[1..], out int number) || number is < 1 or > 13 || pattern[0] is not ('D' or 'I'))
                throw new ArgumentException("珠型が不明です。");
            bool direct = pattern[0] == 'D';
            PlaceStone(Point(0,0));
            PlaceStone(Point(direct ? 0 : 1,-1));
            var third = (direct ? Direct : Indirect)[number - 1];
            PlaceStone(Point(third.X,third.Y));
        }
    }

    private static int Point(int x, int y) => (y + 7) * 15 + x + 7;
    private static RenjuMove AsMove(int point) => new(point % 15, point / 15);
    private static Choice At(int point) => new(point.ToString(), null, point, null, null);
    private static Choice Action(string id) => new(id, null, null, null, null);
    private bool ActingBlack => phase == "choose" ? false : FirstTurn;
    protected override bool HumanTurn => HumanFirst == ActingBlack;
    protected override string TurnName => ActingBlack ? "黒" : "白";
    protected override RenjuOpeningView RenjuOpening => new(phase, Moves.Count + 1, HumanFirst, IdentifyPattern(), candidates.ToArray());
    protected override string Record =>
        $"(;FF[4]GM[4]CA[UTF-8]SZ[15]RU[{RuleName}]PB[{FirstName}]PW[{SecondName}]GC[EngineOptions v1 {(ComputerFirst ? "black" : "white")}: {RandomOptions}; ImmediateWin={Tactical.ToString().ToLowerInvariant()}; BlockOpponentFour={Beginner.ToString().ToLowerInvariant()}; BlockOpponentOpenThree={Beginner.ToString().ToLowerInvariant()}; Opening={opening}; Pattern={IdentifyPattern() ?? "-"}; {string.Join("; ", openingLog)}]" +
        (resultCode is null ? "" : $"RE[{resultCode}]") + string.Concat(Moves) + ")";
    private string RuleName => opening switch { "taraguchi10" => "Taraguchi-10", "preset" => "renju-pattern-practice", _ => "renju-centre-first-v1" };

    private static (int X, int Y) Transform(int x, int y, int t)
    {
        if (t >= 4) x = -x;
        return (t % 4) switch { 0 => (x,y), 1 => (-y,x), 2 => (-x,-y), _ => (y,-x) };
    }
    private static int TransformPoint(int point, int t)
    {
        var (x,y) = Transform(point % 15 - 7, point / 15 - 7,t);
        return Point(x,y);
    }
    private string? IdentifyPattern()
    {
        if (board.Moves.Count < 3 || board.Moves[1].IsPass || board.Moves[2].IsPass) return null;
        var second = board.Moves[1];
        var third = board.Moves[2];
        for (int t = 0; t < 8; t++)
        {
            var white = Transform(second.X-7,second.Y-7,t);
            var black = Transform(third.X-7,third.Y-7,t);
            if (white == (0,-1) && Array.IndexOf(Direct,black) is int d && d >= 0) return $"D{d+1}";
            if (white == (1,-1) && Array.IndexOf(Indirect,black) is int i && i >= 0) return $"I{i+1}";
        }
        return null;
    }
    private bool EquivalentCandidate(int point)
    {
        for (int t = 0; t < 8; t++)
        {
            if (!candidates.Contains(TransformPoint(point,t))) continue;
            bool preservesBoard = Enumerable.Range(0,225).All(p => {
                var q = TransformPoint(p,t);
                return board.At(p%15,p/15) == board.At(q%15,q/15);
            });
            if (preservesBoard) return true;
        }
        return false;
    }
    protected override Choice[] LegalMoves()
    {
        if (phase == "swap")
        {
            var actions = new List<Choice> { Action("keep"), Action("swap") };
            if (Moves.Count == 4) actions.Add(Action("offer10"));
            return actions.ToArray();
        }
        if (phase == "choose") return candidates.Select(At).ToArray();
        int radius = phase == "place" ? Moves.Count : 7;
        var legal = Enumerable.Range(0,225)
            .Where(p => Math.Max(Math.Abs(p%15-7),Math.Abs(p/15-7)) <= radius)
            .Where(p => board.Examine(AsMove(p)).Legal)
            .Where(p => phase != "offer" || !EquivalentCandidate(p))
            .Select(At).ToList();
        if (phase == "normal" && board.Examine(RenjuMove.Pass).Legal) legal.Add(Action("pass"));
        return legal.ToArray();
    }
    protected override bool WinningMove(Choice choice) => choice.To is int point && board.Examine(AsMove(point)).Wins;
    protected override Choice SelectComputerMove(Choice[] choices)
    {
        if (phase is "normal" or "sixth")
        {
            if (Tactical)
            {
                var winning = choices.Where(WinningMove).ToArray();
                if (winning.Length > 0) return winning[Random.Next(winning.Length)];
            }
            if (Beginner)
            {
                var blocks = BeginnerDefense.FindCandidates(board, true, true).ToHashSet();
                var available = choices.Where(choice => choice.To is int point && blocks.Contains(AsMove(point))).ToArray();
                if (available.Length > 0) return available[Random.Next(available.Length)];
            }
            return choices[Random.Next(choices.Length)];
        }
        // The beginner opponents choose an available opening action at random.
        return choices[Random.Next(choices.Length)];
    }
    private void PlaceStone(int? point)
    {
        bool black = FirstTurn;
        if (!board.Play(point is int p ? AsMove(p) : RenjuMove.Pass).Legal) throw new InvalidOperationException("着手は合法ではありません。");
        Moves.Add($";{(black ? 'B' : 'W')}[{GoGame.StoneCoordinate(point,15)}]");
        if (board.Result is not null)
            (resultCode, Result) = board.Result switch { "black-win" => ("B+", "黒勝ち"), "white-win" => ("W+", "白勝ち"), _ => ("0", "引き分け") };
    }
    protected override void Apply(Choice choice)
    {
        if (phase == "swap")
        {
            openingLog.Add($"After{Moves.Count}={choice.Id}");
            if (choice.Id == "swap") HumanFirst = !HumanFirst;
            phase = choice.Id == "offer10" ? "offer" : Moves.Count == 5 ? "sixth" : "place";
            return;
        }
        if (phase == "offer")
        {
            candidates.Add(choice.To!.Value);
            if (candidates.Count == 10)
            {
                openingLog.Add("FifthCandidates=" + string.Join(",", candidates.Select(p => GoGame.StoneCoordinate(p,15))));
                phase = "choose";
            }
            return;
        }
        if (phase == "choose")
        {
            openingLog.Add("ChosenFifth=" + GoGame.StoneCoordinate(choice.To,15));
            candidates.Clear();
            PlaceStone(choice.To);
            phase = "sixth";
            return;
        }
        PlaceStone(choice.To);
        if (phase == "place") phase = "swap";
        else if (phase == "sixth") phase = "normal";
    }
    protected override void ResignCurrent()
    {
        resultCode = ActingBlack ? "W+R" : "B+R";
        Result = ActingBlack ? "白勝ち（投了）" : "黒勝ち（投了）";
    }
}
