from django.db import migrations


ARABIC_TEXT = {
    "Q103": "هل ستوفر المنشأة أماكن جلوس للعملاء على رصيف عام؟",
    "Q104": (
        "هل ستستورد المنشأة أو تصنّع مباشرةً سلعًا خاضعة للضريبة الانتقائية، "
        "مثل منتجات التبغ أو مشروبات الطاقة أو المشروبات المُحلّاة؟"
    ),
    "Q105": (
        "هل ستستضيف المنشأة عروضًا ترفيهية مباشرة، مثل الموسيقى أو الغناء "
        "أو العروض الكوميدية؟"
    ),
}


def repair_arabic_catalog(apps, schema_editor):
    Question = apps.get_model("core", "Question")
    QuestionOption = apps.get_model("core", "QuestionOption")
    using = schema_editor.connection.alias
    for code, text_ar in ARABIC_TEXT.items():
        question = Question.objects.using(using).filter(code=code).first()
        if question is None:
            continue
        Question.objects.using(using).filter(pk=question.pk).update(text_ar=text_ar)
        QuestionOption.objects.using(using).filter(
            question_id=question.pk,
            code="YES",
        ).update(label_ar="نعم")
        QuestionOption.objects.using(using).filter(
            question_id=question.pk,
            code="NO",
        ).update(label_ar="لا")


class Migration(migrations.Migration):
    dependencies = [
        ("core", "0046_make_q061_optional"),
    ]

    operations = [
        migrations.RunPython(repair_arabic_catalog, migrations.RunPython.noop),
    ]
