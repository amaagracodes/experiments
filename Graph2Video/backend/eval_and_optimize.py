"""Sample lessons (mixed subjects) and the textual-feedback metric used by GEPA."""
import dspy

from orchestrator import CourseGraphPlan, check_pedagogy, check_scene_props, topological_sort

SAMPLE_LESSONS = [
    # algorithms
    "Quicksort sorts [5, 3, 8, 1, 9, 4, 2]. Pick the last element as pivot, move smaller elements left and larger right, then recurse on both sides.",
    "Binary search for 7 in the sorted array [1, 3, 5, 7, 9, 11]. Keep low and high pointers, check the middle, discard half each step.",
    # business / marketing
    "Marketing a new granola brand. Define the target audience: busy health-conscious professionals aged 25-40. Position it as a high-protein, low-sugar breakfast. Use Instagram and TikTok for awareness, gym and cafe partnerships for trial, and email for retention. Launch with sampling, then measure conversion and repeat purchase rate and iterate on messaging.",
    "Unit economics for a subscription app: customer acquisition cost (CAC) is what you spend to win a customer; lifetime value (LTV) is the gross margin a customer brings over their life. A healthy business keeps LTV at least 3x CAC and recovers CAC within 12 months.",
    # science
    "Photosynthesis converts light energy into chemical energy. In the light-dependent reactions, chlorophyll absorbs light and splits water, releasing oxygen and producing ATP and NADPH. In the Calvin cycle, the plant uses ATP and NADPH to fix carbon dioxide into glucose.",
    "Newton's three laws: an object stays at rest or in uniform motion unless a force acts on it; force equals mass times acceleration; every action has an equal and opposite reaction. A rocket accelerates because exhaust pushed backward pushes the rocket forward.",
    # humanities / soft skills
    "The causes of World War I are often summarized as MAIN: militarism, alliances, imperialism and nationalism. The assassination of Archduke Franz Ferdinand in 1914 triggered the alliance system, turning a regional crisis into a world war.",
    "Giving effective feedback with the SBI model: describe the Situation, the specific Behavior you observed, and its Impact. Compare 'You were rude' with 'In Monday's standup, you interrupted Sam twice, and the team lost the thread of the update.'",
    "Compound interest: interest is earned on both the principal and previously earned interest. $1,000 at 7% a year grows to about $1,967 after 10 years and $7,612 after 30 years. Starting early matters more than contributing more later.",
    "How a bill becomes law in the US: a member of Congress introduces the bill, a committee reviews and amends it, both the House and Senate must pass the same version, and the President signs or vetoes it. Congress can override a veto with a two-thirds vote in both chambers.",
]


def validate_scene_order(example, pred, trace=None, pred_name=None, pred_trace=None):
    """GEPA metric: score in [0,1] plus textual feedback that names each problem."""
    plan = getattr(pred, "plan", None)
    if not isinstance(plan, CourseGraphPlan):
        return dspy.Prediction(score=0.0, feedback="No valid CourseGraphPlan was produced. Return units with unique node_ids and valid fields.")
    try:
        ordered = topological_sort(plan.nodes)
    except ValueError as e:
        return dspy.Prediction(score=0.0, feedback=(
            f"Graph is not a valid DAG: {e}. prerequisite_ids must reference existing earlier node_ids, with no cycles."))

    structural = check_scene_props(ordered)       # render-breaking: weighted heavily
    pedagogy = check_pedagogy(ordered, example.text)
    score = 1.0 - min(0.6, 0.15 * len(structural)) - min(0.35, 0.05 * len(pedagogy))
    if len(plan.learning_objectives) < 2:
        score -= 0.05
        pedagogy.append("Provide 2-4 measurable learning objectives.")
    if len(ordered) < 4:
        score -= 0.15
        pedagogy.append(f"Only {len(ordered)} scenes; split the lesson into more atomic units.")
    feedback = structural + pedagogy or ["Structure, scene props and learning design all pass."]
    return dspy.Prediction(score=max(0.0, round(score, 3)), feedback=" | ".join(feedback))


def load_examples() -> list[dspy.Example]:
    return [dspy.Example(text=t).with_inputs("text") for t in SAMPLE_LESSONS]
