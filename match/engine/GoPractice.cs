namespace KifuwarabeGoPolypropylene.ThinkEngine;

public sealed partial class Board
{
    internal bool PracticeCanPlay(int color, int point) => IsLegalBeginnerMove(color, point);

    internal AdjudicationReport PracticeAdjudicate(TimeSpan budget) =>
        Copy().AdjudicateSgf(budget, AdjudicationRules.Chinese, includeClosedEyeRetrograde: true);

    internal bool PracticeCaptures(int color, int point)
    {
        var trial = Copy();
        int before = color == 1 ? BlackPrisoners : WhitePrisoners;
        return trial.Play(color, point, false) && (color == 1 ? trial.BlackPrisoners : trial.WhitePrisoners) > before;
    }
}
