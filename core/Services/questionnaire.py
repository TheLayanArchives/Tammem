from dataclasses import dataclass

from core.models import (
    BusinessAnswer,
    Question,
    QuestionRule,
)


VISIBLE = "VISIBLE"
HIDDEN = "HIDDEN"
UNKNOWN = "UNKNOWN"


@dataclass(frozen=True)
class QuestionVisibilityResult:
    question: Question
    state: str
    controlling_question_ids: tuple = ()
    controlling_profile_fields: tuple = ()
    unresolved_rule_ids: tuple = ()


def evaluate_condition(condition, answers, business_profile):
    """Check whether one RuleCondition is satisfied."""

    expected = condition.expected_value

    if condition.source == "ANSWER":
        answer = answers.get(condition.depends_on_question_id)

        if not answer:
            return False

        # Single-select answer
        if answer.selected_option:
            actual = answer.selected_option.code

        else:
            # Multi-select answer
            selected_options = getattr(answer, "selected_options", None)

            if selected_options is not None:
                if hasattr(selected_options, "all"):
                    selected_options = list(selected_options.all())
                else:
                    selected_options = list(selected_options)

                selected_codes = [
                    option.code for option in selected_options
                ]

                if selected_codes:
                    if condition.operator in {"EQUALS", "CONTAINS"}:
                        return expected in selected_codes

                    if condition.operator == "NOT_EQUALS":
                        return expected not in selected_codes

                    return False

            # Boolean, text, numeric, and date answers
            if answer.boolean_value is not None:
                actual = str(answer.boolean_value).lower()

            elif answer.text_value is not None:
                actual = answer.text_value

            elif answer.integer_value is not None:
                actual = str(answer.integer_value)

            elif answer.decimal_value is not None:
                actual = str(answer.decimal_value)

            elif answer.date_value is not None:
                actual = str(answer.date_value)

            else:
                return False

    elif condition.source == "INDUSTRY":
        if not business_profile.activity:
            return False

        if not business_profile.activity.industry:
            return False

        actual = business_profile.activity.industry.code

    elif condition.source == "ACTIVITY":
        if not business_profile.activity:
            return False

        actual = business_profile.activity.code

    else:
        return False

    # Compare the actual value with the expected value
    if condition.operator == "EQUALS":
        return actual == expected

    if condition.operator == "NOT_EQUALS":
        return actual != expected

    if condition.operator == "CONTAINS":
        if not isinstance(actual, str) or not isinstance(expected, str):
            return False

        return expected.lower() in actual.lower()

    if condition.operator == "GREATER_THAN":
        try:
            return float(actual) > float(expected)
        except (ValueError, TypeError):
            return False

    if condition.operator == "LESS_THAN":
        try:
            return float(actual) < float(expected)
        except (ValueError, TypeError):
            return False

    return False


def evaluate_rule(rule, answers, business_profile):
    """Evaluate all conditions belonging to a rule."""

    conditions = list(rule.conditions.all())

    if not conditions:
        return False

    results = [
        evaluate_condition(condition, answers, business_profile)
        for condition in conditions
    ]

    if rule.logic == "ALL":
        return all(results)

    if rule.logic == "ANY":
        return any(results)

    return False


def question_applies_to_business(question, business_profile):
    """Check whether a question applies to the selected business activity."""

    if question.scope == "GENERAL":
        return True

    if question.scope == "PROFILE":
        return True

    if question.scope == "ACTIVITY":
        if not business_profile.activity:
            return False

        return question.activities.filter(
            id=business_profile.activity_id
        ).exists()

    return False


def get_visible_questions(business_profile):
    """Return active questions applicable to the business and its answers."""

    answers = {
        answer.question_id: answer
        for answer in BusinessAnswer.objects.filter(
            business_profile=business_profile
        ).select_related("selected_option")
    }

    visible_questions = []

    questions = Question.objects.filter(
        is_active=True
    ).order_by("display_order")

    for question in questions:
        if not question_applies_to_business(
            question,
            business_profile,
        ):
            continue

        rules = question.rules.filter(is_active=True)

        if not rules.exists():
            visible_questions.append(question)
            continue

        for rule in rules:
            if evaluate_rule(rule, answers, business_profile):
                visible_questions.append(question)
                break

    return visible_questions


def _condition_unknown_controllers(condition, answers, business_profile):
    """Return missing inputs that prevent an existing visibility rule check."""
    if condition.source == "ANSWER":
        question_id = condition.depends_on_question_id
        if question_id is None:
            return {"question_ids": (), "profile_fields": (), "unresolved": True}
        answer = answers.get(question_id)
        if answer is None:
            return {"question_ids": (question_id,), "profile_fields": (), "unresolved": False}

        has_value = bool(answer.selected_option_id)
        if not has_value:
            selected_options = getattr(answer, "selected_options", None)
            if selected_options is not None:
                selected_options = (
                    list(selected_options.all())
                    if hasattr(selected_options, "all")
                    else list(selected_options)
                )
                has_value = bool(selected_options)
        if not has_value:
            has_value = any(
                getattr(answer, field, None) is not None
                and getattr(answer, field, None) != ""
                for field in (
                    "boolean_value", "text_value", "integer_value",
                    "decimal_value", "date_value",
                )
            )
        if not has_value:
            return {"question_ids": (question_id,), "profile_fields": (), "unresolved": False}

        dependency = condition.depends_on_question
        expected_fields = {
            "BOOLEAN": {"boolean_value"},
            "SINGLE": {"selected_option"},
            "MULTIPLE": {"selected_options"},
            "TEXT": {"text_value"},
            "NUMBER": {"integer_value"},
            "DECIMAL": {"decimal_value"},
            "DATE": {"date_value"},
        }.get(dependency.question_type)
        populated_fields = set()
        if answer.selected_option_id:
            populated_fields.add("selected_option")
        selected_options = getattr(answer, "selected_options", None)
        if selected_options is not None:
            selected_options = (
                list(selected_options.all())
                if hasattr(selected_options, "all")
                else list(selected_options)
            )
            if selected_options:
                populated_fields.add("selected_options")
        populated_fields.update(
            field for field in (
                "boolean_value", "text_value", "integer_value",
                "decimal_value", "date_value",
            )
            if getattr(answer, field, None) is not None
            and getattr(answer, field, None) != ""
        )
        if expected_fields is None or populated_fields - expected_fields:
            return {"question_ids": (question_id,), "profile_fields": (), "unresolved": True}

        selected_option = getattr(answer, "selected_option", None)
        if (
            selected_option is not None
            and selected_option.question_id != question_id
        ):
            return {"question_ids": (question_id,), "profile_fields": (), "unresolved": True}
        selected_options = getattr(answer, "selected_options", None)
        if selected_options is not None:
            selected_options = (
                list(selected_options.all())
                if hasattr(selected_options, "all")
                else list(selected_options)
            )
            if any(option.question_id != question_id for option in selected_options):
                return {"question_ids": (question_id,), "profile_fields": (), "unresolved": True}
        return None

    if condition.source == "ACTIVITY" and not business_profile.activity_id:
        return {"question_ids": (), "profile_fields": ("activity",), "unresolved": False}
    if condition.source == "INDUSTRY":
        activity = getattr(business_profile, "activity", None)
        if not business_profile.activity_id or activity is None or not activity.industry_id:
            return {"question_ids": (), "profile_fields": ("activity",), "unresolved": False}
    if condition.source not in {"ANSWER", "ACTIVITY", "INDUSTRY"}:
        return {"question_ids": (), "profile_fields": (), "unresolved": True}
    return None


def evaluate_condition_tri_state(condition, answers, business_profile):
    """Evaluate with the legacy condition rules while preserving unknown inputs."""
    controllers = _condition_unknown_controllers(
        condition,
        answers,
        business_profile,
    )
    if controllers is not None:
        return UNKNOWN, controllers
    if condition.operator not in {
        "EQUALS", "NOT_EQUALS", "CONTAINS", "GREATER_THAN", "LESS_THAN",
    }:
        return UNKNOWN, {
            "question_ids": (),
            "profile_fields": (),
            "unresolved": True,
        }
    return (
        (VISIBLE if evaluate_condition(condition, answers, business_profile) else HIDDEN),
        {"question_ids": (), "profile_fields": (), "unresolved": False},
    )


def evaluate_rule_tri_state(rule, answers, business_profile):
    """Evaluate one question rule using three-valued ALL/ANY semantics."""
    conditions = list(rule.conditions.all())
    if not conditions:
        return UNKNOWN, {
            "question_ids": (),
            "profile_fields": (),
            "unresolved": True,
        }
    evaluated = [
        (condition, *evaluate_condition_tri_state(
            condition,
            answers,
            business_profile,
        ))
        for condition in conditions
    ]
    states = [state for _, state, _ in evaluated]
    if rule.logic == "ALL":
        if HIDDEN in states:
            return HIDDEN, {"question_ids": (), "profile_fields": (), "unresolved": False}
        if UNKNOWN in states:
            relevant = [metadata for _, state, metadata in evaluated if state == UNKNOWN]
            return UNKNOWN, _merge_visibility_controllers(relevant)
        return VISIBLE, {"question_ids": (), "profile_fields": (), "unresolved": False}
    if rule.logic == "ANY":
        if VISIBLE in states:
            return VISIBLE, {"question_ids": (), "profile_fields": (), "unresolved": False}
        if UNKNOWN in states:
            relevant = [metadata for _, state, metadata in evaluated if state == UNKNOWN]
            return UNKNOWN, _merge_visibility_controllers(relevant)
        return HIDDEN, {"question_ids": (), "profile_fields": (), "unresolved": False}
    return UNKNOWN, {"question_ids": (), "profile_fields": (), "unresolved": True}


def _merge_visibility_controllers(items):
    question_ids = sorted({pk for item in items for pk in item["question_ids"]})
    profile_fields = sorted({field for item in items for field in item["profile_fields"]})
    return {
        "question_ids": tuple(question_ids),
        "profile_fields": tuple(profile_fields),
        "unresolved": any(item["unresolved"] for item in items),
    }


def get_question_visibility_results(business_profile):
    """Return tri-state visibility without changing the legacy visible list API."""
    answers = {
        answer.question_id: answer
        for answer in BusinessAnswer.objects.filter(
            business_profile=business_profile,
        ).select_related("selected_option").prefetch_related("selected_options")
    }
    questions = (
        Question.objects
        .filter(is_active=True)
        .order_by("display_order")
        .prefetch_related(
            "activities",
            "rules__conditions__depends_on_question",
        )
    )
    results = []
    for question in questions:
        if question.scope in {"GENERAL", "PROFILE"}:
            scope_state = VISIBLE
            scope_controllers = {"question_ids": (), "profile_fields": (), "unresolved": False}
        elif question.scope == "ACTIVITY":
            applicable_activity_ids = {
                activity.pk for activity in question.activities.all()
            }
            if not applicable_activity_ids:
                # No configured activity can match, even if the business's
                # activity is not yet known.
                scope_state = HIDDEN
                scope_controllers = {"question_ids": (), "profile_fields": (), "unresolved": False}
            elif not business_profile.activity_id:
                scope_state = UNKNOWN
                scope_controllers = {
                    "question_ids": (),
                    "profile_fields": ("activity",),
                    "unresolved": False,
                }
            else:
                scope_state = (
                    VISIBLE
                    if business_profile.activity_id in applicable_activity_ids
                    else HIDDEN
                )
                scope_controllers = {"question_ids": (), "profile_fields": (), "unresolved": False}
        else:
            scope_state = UNKNOWN
            scope_controllers = {"question_ids": (), "profile_fields": (), "unresolved": True}

        if scope_state != VISIBLE:
            results.append(QuestionVisibilityResult(
                question=question,
                state=scope_state,
                controlling_question_ids=scope_controllers["question_ids"],
                controlling_profile_fields=scope_controllers["profile_fields"],
                unresolved_rule_ids=(),
            ))
            continue

        rules = [rule for rule in question.rules.all() if rule.is_active]
        if not rules:
            results.append(QuestionVisibilityResult(question=question, state=VISIBLE))
            continue

        rule_results = [
            (rule, *evaluate_rule_tri_state(rule, answers, business_profile))
            for rule in rules
        ]
        states = [state for _, state, _ in rule_results]
        if VISIBLE in states:
            state = VISIBLE
            controllers = {"question_ids": (), "profile_fields": (), "unresolved": False}
            unresolved_rule_ids = ()
        elif UNKNOWN in states:
            state = UNKNOWN
            unknown_results = [
                (rule, metadata)
                for rule, rule_state, metadata in rule_results
                if rule_state == UNKNOWN
            ]
            controllers = _merge_visibility_controllers(
                [metadata for _, metadata in unknown_results]
            )
            unresolved_rule_ids = tuple(sorted(
                rule.pk for rule, metadata in unknown_results if metadata["unresolved"]
            ))
        else:
            state = HIDDEN
            controllers = {"question_ids": (), "profile_fields": (), "unresolved": False}
            unresolved_rule_ids = ()
        results.append(QuestionVisibilityResult(
            question=question,
            state=state,
            controlling_question_ids=controllers["question_ids"],
            controlling_profile_fields=controllers["profile_fields"],
            unresolved_rule_ids=unresolved_rule_ids,
        ))
    return results
