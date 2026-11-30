/**
 * Writing bank: an original academic phrase bank of reusable sentence templates.
 * Organised by section -> rhetorical move -> function. All templates were written
 * for this project (no text is copied from any published phrasebank); placeholders are in [square brackets].
 */

export const SECTIONS = [
  "abstract",
  "introduction",
  "literature_review",
  "methods",
  "results",
  "discussion",
  "conclusion",
] as const;
export type Section = (typeof SECTIONS)[number];

export const HEDGING_LEVELS = ["none", "low", "medium", "high"] as const;
export type HedgingLevel = (typeof HEDGING_LEVELS)[number];

export interface Move {
  section: Section;
  /** Stable move key, unique within its section. */
  move: string;
  description: string;
  /** Short Vietnamese gloss for the UI. */
  viNote: string;
}

export interface Phrase {
  id: string;
  section: Section;
  move: string;
  function: string;
  template: string;
  hedgingLevel: HedgingLevel;
  note?: string;
}

export const MOVES: Move[] = [
  // Abstract
  { section: "abstract", move: "background", description: "Situate the study in one or two sentences.", viNote: "Bối cảnh: đặt vấn đề ngắn gọn trong 1–2 câu." },
  { section: "abstract", move: "aim", description: "State the purpose or research question.", viNote: "Mục tiêu: nêu mục đích hoặc câu hỏi nghiên cứu." },
  { section: "abstract", move: "method", description: "Summarise design, data and analysis.", viNote: "Phương pháp: tóm tắt thiết kế, dữ liệu và cách phân tích." },
  { section: "abstract", move: "findings", description: "Report the key results.", viNote: "Kết quả: nêu các phát hiện chính." },
  { section: "abstract", move: "implication", description: "State the main conclusion or implication.", viNote: "Hàm ý: kết luận chính và ý nghĩa." },
  // Introduction (CARS)
  { section: "introduction", move: "establish_territory", description: "CARS Move 1: show the topic matters and summarise what is known.", viNote: "CARS bước 1 – Xác lập lãnh địa: chứng minh chủ đề quan trọng, tóm lược hiểu biết hiện có." },
  { section: "introduction", move: "establish_niche", description: "CARS Move 2: identify a gap, problem, or unresolved question.", viNote: "CARS bước 2 – Xác lập khoảng trống: chỉ ra lỗ hổng, mâu thuẫn hoặc câu hỏi chưa được giải đáp." },
  { section: "introduction", move: "occupy_niche", description: "CARS Move 3: state aims, contribution and paper outline.", viNote: "CARS bước 3 – Chiếm lĩnh khoảng trống: nêu mục tiêu, đóng góp và cấu trúc bài." },
  // Literature review
  { section: "literature_review", move: "summarise_sources", description: "Report what prior studies did or found.", viNote: "Tóm lược nguồn: thuật lại nghiên cứu trước đã làm/tìm thấy gì." },
  { section: "literature_review", move: "synthesise", description: "Group, compare and contrast sources.", viNote: "Tổng hợp: nhóm, so sánh và đối chiếu các nguồn." },
  { section: "literature_review", move: "critique", description: "Evaluate strengths and weaknesses of prior work.", viNote: "Phê bình: đánh giá điểm mạnh, điểm yếu của nghiên cứu trước." },
  { section: "literature_review", move: "theoretical_framework", description: "Present the theory or conceptual model that frames the study.", viNote: "Khung lý thuyết: giới thiệu lý thuyết hoặc mô hình khái niệm làm nền cho nghiên cứu." },
  // Methods
  { section: "methods", move: "design_overview", description: "Describe the overall research design and rationale.", viNote: "Tổng quan thiết kế: mô tả thiết kế nghiên cứu và lý do lựa chọn." },
  { section: "methods", move: "participants_data", description: "Describe sample, participants or data sources.", viNote: "Mẫu/dữ liệu: mô tả đối tượng, mẫu hoặc nguồn dữ liệu." },
  { section: "methods", move: "procedure", description: "Describe steps, instruments and materials.", viNote: "Quy trình: mô tả các bước, công cụ và vật liệu." },
  { section: "methods", move: "analysis", description: "Describe how data were analysed.", viNote: "Phân tích: mô tả cách xử lý và phân tích dữ liệu." },
  { section: "methods", move: "statistical_analysis", description: "Specify statistical procedures, assumptions, power and corrections in detail.", viNote: "Phân tích thống kê: nêu chi tiết kiểm định, giả định, cỡ mẫu/power và hiệu chỉnh." },
  { section: "methods", move: "ethics_validity", description: "Address ethics, reliability and validity.", viNote: "Đạo đức và độ tin cậy: đạo đức nghiên cứu, độ tin cậy, độ giá trị." },
  // Results
  { section: "results", move: "orient_reader", description: "Point to tables/figures and preview the results.", viNote: "Định hướng: dẫn người đọc tới bảng/hình và giới thiệu kết quả." },
  { section: "results", move: "report_findings", description: "Report observations and statistics.", viNote: "Báo cáo kết quả: trình bày số liệu và quan sát." },
  { section: "results", move: "comment_findings", description: "Briefly comment on notable or unexpected results.", viNote: "Bình luận ngắn: nhấn mạnh kết quả đáng chú ý hoặc bất ngờ." },
  { section: "results", move: "null_results", description: "Report null, inconclusive or non-significant results honestly.", viNote: "Kết quả không có ý nghĩa thống kê: báo cáo trung thực kết quả null hoặc chưa kết luận được." },
  // Discussion
  { section: "discussion", move: "restate_findings", description: "Restate the main finding in relation to the aim.", viNote: "Nhắc lại phát hiện chính gắn với mục tiêu nghiên cứu." },
  { section: "discussion", move: "interpret", description: "Explain and interpret the findings.", viNote: "Diễn giải: giải thích ý nghĩa và cơ chế của kết quả." },
  { section: "discussion", move: "compare_prior_work", description: "Relate findings to previous studies.", viNote: "So sánh với nghiên cứu trước: đồng thuận hay khác biệt." },
  { section: "discussion", move: "unexpected_findings", description: "Handle results that contradict expectations or hypotheses.", viNote: "Phát hiện bất ngờ: xử lý kết quả trái với kỳ vọng hoặc giả thuyết." },
  { section: "discussion", move: "limitations", description: "Acknowledge limitations and their consequences.", viNote: "Hạn chế: thừa nhận giới hạn và ảnh hưởng của chúng." },
  { section: "discussion", move: "implications", description: "State theoretical or practical implications.", viNote: "Hàm ý: ý nghĩa lý thuyết và thực tiễn." },
  // Conclusion
  { section: "conclusion", move: "summarise", description: "Summarise what the study did and found.", viNote: "Tóm tắt: nghiên cứu đã làm gì và tìm thấy gì." },
  { section: "conclusion", move: "contribution", description: "State the contribution to knowledge.", viNote: "Đóng góp: giá trị mới cho tri thức/thực tiễn." },
  { section: "conclusion", move: "future_work", description: "Recommend further research.", viNote: "Hướng nghiên cứu tiếp theo: đề xuất cho tương lai." },
  { section: "conclusion", move: "closing_statement", description: "End with a final take-home message or call to action.", viNote: "Câu kết: thông điệp mang về hoặc lời kêu gọi hành động." },
  { section: "conclusion", move: "transitions", description: "Signposting and linking expressions usable in any section.", viNote: "Từ nối và chuyển ý: dùng được ở mọi phần của bài." },
];

type Row = [fn: string, hedging: HedgingLevel, template: string, note?: string];

const RAW: Record<string, Row[]> = {
  "abstract/background": [
    ["introduce topic importance", "none", "[Topic] has become a central concern in [field] because of [reason]."],
    ["state problem briefly", "low", "Despite growing interest in [topic], little is known about [specific aspect]."],
  ],
  "abstract/aim": [
    ["state purpose", "none", "This study examines [relationship/phenomenon] in [context]."],
    ["state research question", "none", "We ask whether [variable A] affects [variable B] among [population]."],
  ],
  "abstract/method": [
    ["summarise design and data", "none", "Using [design] with data from [number] [participants/cases], we [analysis performed]."],
    ["name analytic approach", "none", "Data were analysed with [method] to estimate [quantity]."],
  ],
  "abstract/findings": [
    ["report main result", "none", "The results show that [main finding] ([statistic])."],
    ["report secondary result", "none", "In addition, [secondary finding] was observed for [subgroup]."],
  ],
  "abstract/implication": [
    ["state conclusion", "medium", "These findings suggest that [implication] for [audience/field]."],
    ["state practical value", "none", "The study offers [practitioners/policy makers] a basis for [action]."],
  ],
  "introduction/establish_territory": [
    ["claim centrality", "none", "[Topic] plays an increasingly important role in [field/domain]."],
    ["claim centrality with evidence", "none", "Over the past [period], [topic] has attracted considerable attention from [researchers/practitioners] [citation]."],
    ["state real-world relevance", "none", "[Problem] affects [population/sector], costing an estimated [figure] each year [citation]."],
    ["make topic generalisation", "none", "It is widely recognised that [general statement about the topic] [citation]."],
    ["review prior research briefly", "none", "Previous work has examined [aspect 1], [aspect 2] and [aspect 3] [citations]."],
    ["define key concept", "none", "In this paper, [term] refers to [definition], following [author] [citation]."],
  ],
  "introduction/establish_niche": [
    ["indicate gap", "low", "However, few studies have investigated [specific aspect] in [context]."],
    ["indicate gap strongly", "none", "To date, no study has systematically compared [A] and [B] under [condition]."],
    ["counter-claim", "medium", "While [prior claim] is well established, it remains unclear whether it holds for [new context]."],
    ["raise a question", "none", "A key unanswered question is how [process] influences [outcome]."],
    ["note conflicting evidence", "none", "Findings on [topic] remain inconsistent: some studies report [result A] [citation], whereas others report [result B] [citation]."],
    ["note methodological gap", "none", "Most existing studies rely on [method/data], which limits [what can be concluded] [citations]."],
    ["continue a tradition", "none", "Building on [author]'s work on [topic], there is a need to extend the analysis to [new area]."],
  ],
  "introduction/occupy_niche": [
    ["state aim", "none", "The aim of this study is to [aim]."],
    ["state research questions", "none", "Specifically, this paper addresses the following questions: (1) [RQ1]; (2) [RQ2]."],
    ["state hypothesis", "none", "We hypothesise that [variable A] is positively associated with [variable B]."],
    ["announce contribution", "none", "This paper makes [number] contributions. First, [contribution 1]. Second, [contribution 2]."],
    ["state value of study", "medium", "By [doing X], the study provides [type of insight] that can inform [audience/practice]."],
    ["outline paper structure", "none", "The remainder of this paper is organised as follows. Section [n] reviews [topic]; Section [n] describes [methods]; Section [n] presents [results]."],
  ],
  "literature_review/summarise_sources": [
    ["report study focus", "none", "[Author] [citation] investigated [topic] using [method] and found that [finding]."],
    ["report author position", "none", "According to [author] [citation], [claim]."],
    ["report with reporting verb", "none", "[Author] [citation] argues that [claim], drawing on evidence from [source]."],
    ["summarise body of work", "none", "A substantial body of research has examined [topic], focusing mainly on [aspect] [citations]."],
    ["trace development", "none", "Early research on [topic] concentrated on [aspect]; more recent studies have shifted towards [new aspect] [citations]."],
  ],
  "literature_review/synthesise": [
    ["group similar findings", "none", "Several studies converge on the view that [shared finding] [citations]."],
    ["contrast sources", "none", "In contrast to [author A] [citation], [author B] [citation] reports that [different finding]."],
    ["identify themes", "none", "The literature can be organised into [number] main strands: [strand 1], [strand 2] and [strand 3]."],
    ["note agreement", "low", "There is broad agreement that [claim], although the size of the effect varies across studies [citations]."],
    ["note debate", "none", "The question of whether [issue] remains a matter of debate [citations]."],
  ],
  "literature_review/critique": [
    ["identify limitation of prior work", "medium", "A limitation of these studies is that they [limitation], which may [consequence]."],
    ["question generalisability", "medium", "Because [study] relied on [sample/context], its conclusions may not extend to [other context]."],
    ["acknowledge strength", "none", "A notable strength of [author]'s approach is [strength]."],
    ["point to unexamined assumption", "low", "Much of this work assumes that [assumption], an assumption that has rarely been tested [citations]."],
  ],
  "methods/design_overview": [
    ["describe design", "none", "This study adopted a [qualitative/quantitative/mixed-methods] [design] design."],
    ["justify design", "none", "A [design] was chosen because it allows [advantage], which is necessary to answer [RQ]."],
    ["situate in prior method", "none", "The approach follows the procedure described by [author] [citation], with modifications to [aspect]."],
    ["state setting", "none", "The study was conducted in [setting/location] between [start date] and [end date]."],
  ],
  "methods/participants_data": [
    ["describe sample", "none", "The sample consisted of [number] [participants], aged [range] (M = [mean], SD = [sd])."],
    ["describe recruitment", "none", "Participants were recruited through [channel] using [sampling method] sampling."],
    ["state inclusion criteria", "none", "Eligible [participants/records] were those who [criterion 1] and [criterion 2]; [exclusion criterion] were excluded."],
    ["describe dataset", "none", "Data were drawn from [dataset/source], which covers [scope] for the period [years]."],
    ["report attrition", "none", "Of the [number] initially contacted, [number] completed [the procedure], giving a response rate of [percentage]."],
  ],
  "methods/procedure": [
    ["describe instrument", "none", "[Construct] was measured with [instrument] [citation], comprising [number] items rated on a [scale] scale."],
    ["describe steps in sequence", "none", "First, [step 1]. Next, [step 2]. Finally, [step 3]."],
    ["describe pilot", "none", "The [instrument/protocol] was piloted with [number] [participants] and revised to [change]."],
    ["describe materials", "none", "[Material/equipment] ([manufacturer/version]) was used to [purpose]."],
    ["describe data collection", "none", "Data were collected through [method] lasting approximately [duration] each."],
  ],
  "methods/analysis": [
    ["name statistical test", "none", "[Test] was used to compare [groups/variables] on [outcome]."],
    ["describe model", "none", "We estimated a [model type] with [outcome] as the dependent variable and [predictors] as predictors, controlling for [covariates]."],
    ["describe qualitative coding", "none", "Transcripts were coded using [approach], following the steps outlined by [author] [citation]."],
    ["state software", "none", "All analyses were performed in [software] (version [n])."],
    ["state significance threshold", "none", "Statistical significance was set at [alpha level]."],
    ["handle missing data", "none", "Missing values ([percentage]) were handled using [method]."],
  ],
  "methods/ethics_validity": [
    ["state ethical approval", "none", "Ethical approval was obtained from [committee] (reference [number])."],
    ["state informed consent", "none", "All participants provided informed consent before taking part."],
    ["report reliability", "none", "Internal consistency was [acceptable/good] (Cronbach's α = [value])."],
    ["report inter-rater agreement", "none", "[Number] coders independently coded [proportion] of the data; agreement was [statistic] = [value]."],
  ],
  "results/orient_reader": [
    ["refer to table", "none", "Table [n] presents [descriptive statistics/results] for [variables]."],
    ["refer to figure", "none", "As shown in Figure [n], [variable] [increased/decreased] over [period]."],
    ["preview results", "none", "This section first reports [result type 1] and then [result type 2]."],
  ],
  "results/report_findings": [
    ["report significant difference", "none", "[Group A] scored significantly higher than [Group B] on [outcome] ([statistic], p = [value])."],
    ["report non-significant result", "none", "No significant difference was found between [A] and [B] ([statistic], p = [value])."],
    ["report correlation", "none", "[Variable A] was [positively/negatively] correlated with [variable B] (r = [value], p = [value])."],
    ["report proportion", "none", "[Percentage] of [participants] reported [response/behaviour]."],
    ["report regression", "none", "[Predictor] was a significant predictor of [outcome] (β = [value], 95% CI [lower, upper])."],
    ["report qualitative theme", "none", "[Number] themes emerged from the analysis: [theme 1], [theme 2] and [theme 3]."],
    ["illustrate theme with quote", "none", "This theme is illustrated by [participant ID], who stated: \"[quotation]\"."],
    ["report trend", "none", "[Variable] rose steadily from [value] in [year] to [value] in [year]."],
  ],
  "results/comment_findings": [
    ["highlight notable result", "none", "Of particular note is [result], which [brief comment]."],
    ["flag unexpected result", "none", "Contrary to expectations, [result] was observed."],
    ["state hypothesis support", "none", "These results [support/do not support] Hypothesis [n]."],
    ["give tentative comment", "medium", "This pattern may reflect [possible reason], which is examined further in the Discussion."],
  ],
  "discussion/restate_findings": [
    ["restate aim and main finding", "none", "This study set out to [aim]. The main finding is that [finding]."],
    ["answer research question", "none", "In answer to [RQ], the results indicate that [answer]."],
    ["summarise pattern", "none", "Taken together, the results show a consistent pattern of [pattern]."],
  ],
  "discussion/interpret": [
    ["offer explanation", "medium", "One possible explanation for this result is that [explanation]."],
    ["offer alternative explanation", "medium", "Alternatively, the effect might be attributable to [alternative factor]."],
    ["propose mechanism", "medium", "This finding is consistent with a mechanism in which [mechanism]."],
    ["interpret unexpected result", "medium", "The unexpected [result] could be due to [reason], although this requires further testing."],
    ["state confidence cautiously", "high", "It is conceivable that [claim], but the present data do not allow firm conclusions."],
    ["state confident interpretation", "none", "The data strongly indicate that [interpretation]."],
  ],
  "discussion/compare_prior_work": [
    ["confirm prior findings", "none", "This result is in line with [author] [citation], who also found that [finding]."],
    ["extend prior findings", "none", "These findings extend earlier work [citation] by showing that [new aspect]."],
    ["contradict prior findings", "none", "In contrast to [author] [citation], we found no evidence that [claim]."],
    ["explain discrepancy", "medium", "The discrepancy with [author] [citation] may stem from differences in [sample/method/context]."],
    ["partial agreement", "none", "Our results partly agree with [citation]: [aspect A] was replicated, whereas [aspect B] was not."],
    ["first to show", "medium", "To the best of our knowledge, this is the first study to [novel contribution]."],
  ],
  "discussion/limitations": [
    ["introduce limitations", "none", "Several limitations of this study should be acknowledged."],
    ["sample limitation", "medium", "The sample was limited to [population/context], which may restrict the generalisability of the findings."],
    ["design limitation", "none", "Because the design was [cross-sectional/observational], causal relationships cannot be inferred."],
    ["measurement limitation", "medium", "[Variable] was measured by [self-report/proxy], which may have introduced [bias]."],
    ["mitigate limitation", "low", "Although [limitation], [mitigating factor] reduces the likelihood that this affected the main results."],
    ["link limitation to future work", "medium", "Future studies could address this limitation by [approach]."],
  ],
  "discussion/implications": [
    ["theoretical implication", "medium", "These findings suggest that [theory/model] should take [factor] into account."],
    ["practical implication", "none", "For [practitioners/organisations], the results point to the value of [action]."],
    ["policy implication", "medium", "Policy makers may wish to consider [policy action] in light of [finding]."],
    ["methodological implication", "none", "Methodologically, the study shows that [method] can be applied to [new context]."],
  ],
  "conclusion/summarise": [
    ["summarise study", "none", "This paper has examined [topic] using [method] in [context]."],
    ["summarise key findings", "none", "The study found that [finding 1] and that [finding 2]."],
    ["return to aim", "none", "The initial question can now be answered: [answer]."],
  ],
  "conclusion/contribution": [
    ["state contribution", "none", "The study contributes to [field] by [contribution]."],
    ["state significance", "none", "This evidence supports the view that [claim], a position that more studies now share [citations]."],
    ["state novelty", "none", "Unlike previous work, this study [distinctive feature]."],
  ],
  "conclusion/future_work": [
    ["recommend further research", "none", "Further research is needed to [goal]."],
    ["suggest specific study", "medium", "A [longitudinal/experimental] study could establish whether [relationship] holds over time."],
    ["suggest new context", "medium", "It would be worthwhile to replicate this study in [other context/population]."],
    ["suggest open question", "medium", "An open question is whether [issue], which future work might explore using [method]."],
  ],
  "conclusion/transitions": [
    ["add information", "none", "In addition, [point]. / Furthermore, [point]."],
    ["contrast", "none", "However, [contrasting point]. / By contrast, [contrasting point]."],
    ["concede", "none", "Although [concession], [main claim]."],
    ["give example", "none", "For example, [example]. / This is illustrated by [example]."],
    ["show cause", "none", "Because of [cause], [effect]. / As a result, [effect]."],
    ["sequence", "none", "First, [point 1]. Second, [point 2]. Finally, [point 3]."],
    ["summarise", "none", "In sum, [summary]. / Overall, [summary]."],
    ["refer back", "none", "As noted in Section [n], [point]."],
    ["hedge with modal verb", "medium", "[Claim] may / might / could [verb] [object].", "Hedging: use modal verbs to soften a claim."],
    ["hedge with lexical verb", "medium", "The evidence appears to / seems to / tends to [verb phrase].", "Hedging: lexical verbs signal tentativeness."],
    ["hedge with adverb", "medium", "[Claim] is possibly / probably / likely [complement].", "Hedging: adverbs and adjectives of probability."],
    ["hedge with limiting phrase", "high", "Under the conditions examined here, [claim].", "Hedging: restrict the scope of a claim."],
    ["boost claim", "none", "The results clearly demonstrate that [claim].", "Boosting: use only when evidence is strong."],
  ],
};

/**
 * Additional templates, appended after RAW so existing ids stay stable.
 * Every template below is original wording written for this project.
 */
const EXTRA: Record<string, Row[]> = {
  "abstract/background": [
    ["open with a field-level fact", "none", "In [field], [phenomenon] is now regarded as a leading source of [problem/opportunity]."],
    ["open with a practical need", "none", "[Practitioners/Organisations] increasingly need reliable evidence on [topic] to decide [what]."],
    ["state what is known", "medium", "Existing evidence indicates that [known relationship], though most of it comes from [limited context]."],
    ["state unresolved issue", "medium", "It remains uncertain how [factor] shapes [outcome] when [condition]."],
    ["note conflicting literature", "none", "Reports on [topic] disagree: some find [result A], others [result B]."],
    ["name the knowledge gap", "none", "What is missing is evidence on [specific aspect] for [population/setting]."],
    ["introduce scale of problem", "low", "Each year, [problem] affects roughly [figure] [people/units] in [region/sector]."],
    ["motivate with recent change", "none", "Recent shifts in [development] have made it pressing to understand [issue]."],
  ],
  "abstract/aim": [
    ["state objective with verb", "none", "The objective was to [assess/compare/estimate] [target] in [population]."],
    ["state dual aim", "none", "We pursue two aims: to [aim 1] and to [aim 2]."],
    ["state hypothesis", "none", "We tested the hypothesis that [variable A] predicts [variable B]."],
    ["frame as a comparison", "none", "This paper compares [option A] with [option B] with respect to [criterion]."],
    ["state exploratory aim", "none", "We explore how [participants] experience [phenomenon] in [setting]."],
    ["state evaluative aim", "none", "The study evaluates whether [intervention] improves [outcome] relative to [comparator]."],
    ["state developmental aim", "none", "We develop and validate a [tool/model] for [purpose]."],
    ["state review aim", "none", "This review synthesises [number] studies on [topic] to clarify [question]."],
  ],
  "abstract/method": [
    ["describe experimental design", "none", "[Number] [participants/samples] were randomly allocated to [condition A] or [condition B]."],
    ["describe survey", "none", "A survey of [number] [respondents] in [location] collected data on [constructs]."],
    ["describe qualitative approach", "none", "We conducted [number] semi-structured interviews and analysed them thematically."],
    ["describe secondary data", "none", "We analysed [dataset], covering [years] and [number] observations."],
    ["describe longitudinal design", "none", "[Participants] were followed for [duration] with assessments at [time points]."],
    ["describe systematic search", "none", "We searched [databases] for studies published between [year] and [year] and screened [number] records."],
    ["describe modelling approach", "none", "A [model type] was fitted to [data], and its performance was assessed by [metric]."],
    ["describe mixed methods", "none", "We combined [quantitative method] with [qualitative method] in a [sequential/concurrent] design."],
  ],
  "abstract/findings": [
    ["report effect size", "none", "[Group A] differed from [Group B] by [effect size] ([confidence interval])."],
    ["report direction of association", "none", "Higher [variable A] was associated with [higher/lower] [variable B] ([statistic])."],
    ["report null result", "none", "[Intervention] did not change [outcome] relative to [comparator] ([statistic])."],
    ["report percentage change", "none", "[Outcome] changed by [percentage] between [time 1] and [time 2]."],
    ["report qualitative themes", "none", "[Number] themes were identified: [theme 1], [theme 2] and [theme 3]."],
    ["report model performance", "none", "The final model achieved [metric] = [value] on held-out data."],
    ["report heterogeneity", "none", "Effects varied across [subgroups], being strongest for [subgroup]."],
    ["report unexpected result", "none", "Unexpectedly, [result] emerged for [condition]."],
  ],
  "abstract/implication": [
    ["state theoretical implication", "none", "The results refine accounts of [phenomenon] by showing [new element]."],
    ["state policy implication", "medium", "Decision makers could use these results to [action] in [domain]."],
    ["call for replication", "none", "Replication in [other setting] is needed before the results are generalised."],
    ["state limited implication", "high", "Given [limitation], the findings should be treated as preliminary guidance for [audience]."],
    ["state methodological value", "none", "The approach offers a reusable template for studying [related problems]."],
    ["point to future work", "none", "Future work should test whether [relationship] persists in [context]."],
    ["state clinical or field relevance", "medium", "Such findings could inform [practice/guideline] for [group]."],
    ["state take-home message", "high", "Overall, [short conclusion] appears to hold under [conditions]."],
  ],
  "introduction/establish_territory": [
    ["note growing scholarly attention", "none", "Scholars have devoted growing attention to [topic] since [event/year] [citations]."],
    ["describe a persistent challenge", "none", "[Challenge] remains one of the most stubborn obstacles facing [field/practice] [citation]."],
    ["frame in historical context", "none", "The study of [topic] has a long history, dating from [early work] [citation]."],
    ["cite policy or institutional relevance", "none", "Reports by [organisation] [citation] identify [topic] as a priority for [sector]."],
  ],
  "introduction/establish_niche": [
    ["point to a neglected population", "low", "Little attention has been paid to [group], even though they are [affected/relevant] in [way] [citation]."],
    ["point to outdated evidence", "medium", "Evidence on [topic] largely predates [development], so its current relevance is unclear [citation]."],
    ["point to unsettled mechanism", "none", "The mechanism linking [factor] and [outcome] has not been established [citation]."],
  ],
  "introduction/occupy_niche": [
    ["announce methodological approach", "none", "To do so, we [analyse/survey/model] [data] using [approach]."],
    ["preview main result", "none", "The analysis reveals that [headline finding], with consequences for [area]."],
    ["state scope", "none", "The analysis is restricted to [scope], leaving [excluded aspect] for future work."],
    ["connect aim to gap", "none", "Addressing the gap above, this study asks [question] in [setting]."],
  ],
  "literature_review/summarise_sources": [
    ["report sample and finding", "none", "Using a sample of [number] [participants], [author] [citation] showed that [finding]."],
    ["report methodological choice", "none", "[Author] [citation] adopted [method] to examine [topic]."],
    ["report contrasting setting", "none", "In [country/context], [author] [citation] reported that [finding]."],
    ["report review conclusion", "none", "A review by [author] [citation] concluded that [conclusion] across [number] studies."],
    ["report theoretical claim", "none", "[Author] [citation] proposed that [theoretical claim]."],
  ],
  "literature_review/synthesise": [
    ["map chronological shift", "none", "Interest moved from [earlier focus] in the [decade] to [later focus] more recently [citations]."],
    ["identify shared assumption", "none", "Across these accounts runs a shared assumption that [assumption] [citations]."],
    ["note methodological split", "medium", "Studies using [method A] tend to report [finding], whereas those using [method B] report [other finding] [citations]."],
    ["note cumulative evidence", "medium", "Taken together, these studies suggest that [tentative conclusion]."],
    ["note cross-context variation", "none", "Results differ by [setting/population]: [result] in [context A] but [result] in [context B] [citations]."],
  ],
  "literature_review/critique": [
    ["question measurement quality", "none", "Several of these studies measure [construct] with [crude measure], which weakens comparisons [citations]."],
    ["note small samples", "none", "The evidence base is thin: most studies enrolled fewer than [number] [participants] [citations]."],
    ["note absence of replication", "none", "Few of these findings have been replicated independently [citations]."],
    ["note causal inference problem", "medium", "Because most studies are correlational, the direction of influence remains unclear [citations]."],
    ["recognise valid contribution", "none", "[Author]'s work is valuable for demonstrating [contribution], even if [limitation]."],
    ["identify bias risk", "medium", "Reliance on [source] may have inflated estimates of [quantity] [citation]."],
  ],
  "literature_review/theoretical_framework": [
    ["introduce guiding theory", "none", "This study is guided by [theory], which holds that [core proposition] [citation]."],
    ["justify theory choice", "none", "[Theory] was selected because it explains [phenomenon] better than [alternative] when [condition]."],
    ["present key constructs", "none", "The framework comprises [number] constructs: [construct 1], [construct 2] and [construct 3]."],
    ["state relationships among constructs", "none", "Within the framework, [construct A] is expected to influence [construct B] through [construct C]."],
    ["derive hypothesis from theory", "none", "From [theory], it follows that [hypothesis]."],
    ["adapt an existing model", "none", "We adapt [model] [citation] by adding [new element] to capture [aspect]."],
    ["acknowledge competing theories", "none", "Competing accounts, notably [theory A] and [theory B], offer different predictions about [outcome]."],
    ["define operational link", "none", "Each construct is operationalised through [measure], as detailed in the Methods."],
    ["note theory limits", "none", "A recognised limit of [theory] is that it says little about [aspect] [citation]."],
  ],
  "methods/design_overview": [
    ["describe comparison groups", "none", "Participants were assigned to [number] groups: [group 1] and [group 2]."],
    ["describe case selection", "none", "[Number] cases were selected purposively to represent [variation]."],
    ["state timeline", "none", "The study unfolded in [number] phases over [duration]."],
    ["state preregistration", "none", "The design, hypotheses and analysis plan were preregistered at [registry] ([identifier])."],
    ["state reporting guideline", "none", "The study is reported in accordance with [guideline]."],
  ],
  "methods/participants_data": [
    ["justify sample size by power", "none", "A sample of [number] was needed to detect [effect size] with [power] power at [alpha level]."],
    ["justify sample size by saturation", "none", "Recruitment continued until no new themes emerged, which occurred after [number] interviews."],
    ["justify sample size by precision", "none", "The target of [number] gives a margin of error of about [value] for [estimate]."],
    ["describe stratification", "none", "The sample was stratified by [variable] to ensure that each [group] was represented."],
    ["report sample characteristics", "none", "Table [n] summarises participant characteristics, including [variables]."],
    ["describe data source reliability", "none", "[Source] is maintained by [organisation] and is widely used for [purpose] [citation]."],
  ],
  "methods/procedure": [
    ["describe randomisation", "none", "Allocation followed a computer-generated sequence, concealed until [point]."],
    ["describe blinding", "none", "[Assessors/Participants] were blind to [allocation/condition] throughout."],
    ["describe translation of instruments", "none", "The [instrument] was translated into [language] using forward and back translation."],
    ["describe sample preparation", "none", "[Samples] were [prepared/stored] at [condition] for [duration] before [step]."],
    ["describe interview protocol", "none", "Interviews followed a guide covering [topics] and lasted [duration] on average."],
  ],
  "methods/analysis": [
    ["describe data cleaning", "none", "Records with [problem] were removed before analysis, leaving [number] observations."],
    ["describe transformation", "none", "[Variable] was [log-transformed/standardised] to [reason]."],
    ["describe sensitivity analysis", "none", "To test robustness, we repeated the analysis with [alternative specification]."],
    ["describe thematic analysis steps", "none", "[Number] researchers read the transcripts, generated initial codes, and grouped them into themes."],
  ],
  "methods/statistical_analysis": [
    ["check assumptions", "none", "Normality and homogeneity of variance were assessed with [tests] before [parametric test]."],
    ["state non-parametric alternative", "none", "Where assumptions were violated, [non-parametric test] was used instead."],
    ["state multiple-comparison correction", "none", "P-values were adjusted for multiple comparisons using [method]."],
    ["state effect size measure", "none", "Effect sizes are reported as [Cohen's d/odds ratio/eta squared] with [confidence level]% confidence intervals."],
    ["describe model selection", "none", "Candidate models were compared with [criterion], and the model with the lowest value was retained."],
    ["describe clustering", "none", "Standard errors were clustered at the level of [unit] to account for [dependence]."],
    ["describe interaction test", "none", "We tested whether the effect of [A] on [B] varied by [moderator] by adding a [A × moderator] term."],
    ["describe sensitivity analysis for power", "none", "The sensitivity analysis showed that the sample was able to detect effects of at least [effect size]."],
    ["state two-sided testing", "none", "All tests were two-sided with a significance level of [alpha level]."],
  ],
  "methods/ethics_validity": [
    ["report anonymisation", "none", "Data were anonymised before analysis, and identifiers were stored separately."],
    ["report data protection", "none", "Data handling complied with [regulation/policy], and files were held on [secure storage]."],
    ["report member checking", "none", "Participants reviewed summaries of their interviews to confirm that [aspect] was represented accurately."],
    ["report triangulation", "none", "Findings were triangulated across [source 1] and [source 2] to strengthen credibility."],
    ["report content validity", "none", "A panel of [number] experts rated each item for relevance, retaining those scoring above [threshold]."],
    ["report conflict of interest", "none", "The authors declare [no conflict of interest/the following interests]: [details]."],
    ["report vulnerable participants", "none", "Additional safeguards were applied for [vulnerable group], including [safeguard]."],
    ["report construct validity", "none", "Factor analysis supported a [number]-factor structure, explaining [percentage] of the variance."],
  ],
  "results/orient_reader": [
    ["introduce descriptive overview", "none", "We begin with descriptive statistics before turning to [main analyses]."],
    ["guide reader through a figure", "none", "Figure [n] plots [y variable] against [x variable]; each [line/bar] represents [group]."],
    ["describe table layout", "none", "Table [n] reports [statistic] for each [unit], with [column] in the final column."],
    ["draw attention to key panel", "none", "Panel [letter] of Figure [n] shows [feature] most clearly."],
    ["explain figure notation", "none", "Error bars denote [standard error/95% confidence intervals]; asterisks mark [significance level]."],
    ["point to supplementary material", "none", "Additional breakdowns by [variable] are given in Supplementary Table [n]."],
    ["state the order of reporting", "none", "Results are reported in the order of the research questions."],
  ],
  "results/report_findings": [
    ["report mean difference with interval", "none", "The mean difference was [value] (95% CI [lower, upper])."],
    ["report odds ratio", "none", "[Exposure] was associated with higher odds of [outcome] (OR = [value], 95% CI [lower, upper])."],
    ["report variance explained", "none", "The model explained [percentage] of the variance in [outcome] (R² = [value])."],
    ["report interaction", "none", "A significant [A × B] interaction indicated that [pattern] (F = [value], p = [value])."],
  ],
  "results/comment_findings": [
    ["contrast two findings", "none", "While [result A] held across [groups], [result B] was confined to [subgroup]."],
    ["note robustness", "none", "This result was stable across [alternative specifications]."],
    ["note magnitude", "none", "The effect was small in absolute terms ([value]) but consistent across [units]."],
    ["note a pattern across measures", "none", "A similar pattern appeared for [measure 2], although the differences were smaller."],
    ["flag a subgroup difference", "none", "Notably, [subgroup] diverged from the overall pattern: [result]."],
    ["defer interpretation", "none", "Possible reasons for this pattern are taken up in the Discussion."],
  ],
  "results/null_results": [
    ["report absence of effect", "none", "[Intervention] had no detectable effect on [outcome] ([statistic], p = [value])."],
    ["report equivalence", "medium", "The difference between groups fell within the equivalence bounds of [bounds], suggesting [conclusion]."],
    ["report wide interval", "medium", "The confidence interval ([lower, upper]) is wide, so the data are compatible with both [small effect] and [no effect]."],
    ["distinguish absence from lack of power", "medium", "A non-significant result here may reflect limited power rather than a true absence of effect."],
    ["report hypothesis not supported", "none", "Hypothesis [n] was not supported: [variable A] did not predict [variable B] ([statistic])."],
    ["report consistent null across models", "none", "No association emerged in any of the [number] specifications tested."],
    ["report null in subgroup", "none", "Among [subgroup], [outcome] did not differ by [condition] ([statistic])."],
    ["report inconclusive evidence", "medium", "The evidence on [question] is inconclusive given [sample size/variability]."],
    ["report Bayesian evidence", "none", "A Bayes factor of [value] provides [weak/moderate] evidence for the null over the alternative."],
  ],
  "discussion/restate_findings": [
    ["lead with strongest finding", "none", "The strongest result of this study is that [finding]."],
    ["restate hypothesis outcome", "none", "As predicted, [variable A] was linked to [variable B]."],
    ["restate with contrast", "none", "Whereas [expected result] was anticipated, the data show [observed result]."],
    ["restate multiple findings briefly", "none", "[Number] findings stand out: [finding 1], [finding 2] and [finding 3]."],
    ["restate partial support", "low", "The hypotheses were partly supported: [supported part], but not [unsupported part]."],
    ["restate with effect size", "none", "[Outcome] differed by [effect size] between [conditions], a [small/moderate/large] effect."],
    ["frame against the problem", "none", "Returning to the problem of [problem], the results show that [answer]."],
  ],
  "discussion/interpret": [
    ["link result to theory", "medium", "Viewed through [theory], this pattern suggests that [theoretical reading]."],
    ["rule out an alternative", "medium", "[Alternative explanation] seems unlikely because [reason]."],
    ["weigh competing explanations", "medium", "Both [explanation A] and [explanation B] are compatible with the data; distinguishing them will need [design]."],
    ["interpret magnitude", "none", "An effect of this size is [meaningful/modest] in the context of [field benchmark]."],
  ],
  "discussion/compare_prior_work": [
    ["match magnitude", "low", "The size of the association is comparable to that reported by [author] [citation]."],
    ["differ in magnitude", "medium", "Our estimate is larger than those of [citation], possibly because [reason]."],
    ["place in the literature", "none", "These results add a [setting/population] perspective to a literature dominated by [other setting] [citation]."],
    ["contrast methods and results", "none", "Studies using [method A] [citation] reached [conclusion]; our [method B] points the other way."],
  ],
  "discussion/unexpected_findings": [
    ["acknowledge surprise", "none", "Contrary to our prediction, [variable A] was not related to [variable B]."],
    ["offer tentative reason", "medium", "A possible reason for this surprise is that [reason]."],
    ["check for artefact", "none", "We checked whether [artefact] accounts for the result, but [check] argues against this."],
    ["relate to prior surprises", "none", "A similar anomaly was noted by [author] [citation], who attributed it to [cause]."],
    ["advise caution on interpretation", "high", "Because this result was not anticipated, it should be treated as hypothesis-generating."],
    ["suggest a follow-up test", "medium", "A targeted study of [aspect] could establish whether the pattern is genuine."],
    ["note reversed direction", "none", "The direction of the effect was opposite to what [theory] predicts."],
    ["revisit assumptions", "medium", "This finding may call for revisiting the assumption that [assumption]."],
    ["note data-quality check", "none", "Inspection of [data feature] revealed no error that accounts for this result."],
  ],
  "discussion/limitations": [
    ["acknowledge single-site data", "medium", "Data came from a single [site/institution], so the results may not transfer to [other settings]."],
    ["acknowledge attrition", "medium", "Attrition of [percentage] between waves may have biased [estimate]."],
    ["acknowledge self-selection", "medium", "Participation was voluntary, and those who took part may differ from those who declined."],
    ["limitation with mitigation via robustness", "none", "Although [limitation], results held under [alternative specification], which lessens this concern."],
    ["limitation with mitigation via design", "medium", "[Limitation] was partly offset by [design feature], although some bias may remain."],
  ],
  "discussion/implications": [
    ["recommend policy change", "low", "Authorities should consider [policy] as a means of [goal], particularly for [group]."],
    ["recommend phased implementation", "medium", "A phased rollout of [measure], evaluated at each stage, would let [stakeholders] verify [outcome] before scaling."],
    ["recommend resource allocation", "medium", "Resources might be better directed to [priority] than to [alternative]."],
    ["recommend training", "medium", "Training programmes for [professionals] could incorporate [element] to improve [outcome]."],
    ["recommend monitoring", "low", "Agencies should monitor [indicator] to detect [problem] early."],
    ["state educational implication", "none", "In classrooms, the findings point towards [teaching approach] for [learners]."],
    ["state implication for research design", "low", "Researchers studying [topic] should [design recommendation] to avoid [problem]."],
  ],
  "conclusion/summarise": [
    ["restate purpose and approach", "none", "The purpose of this paper was to [purpose]; to this end we [approach]."],
    ["list findings in order", "none", "In brief, [finding 1], [finding 2] and [finding 3]."],
    ["summarise in one sentence", "none", "In one sentence: [core message]."],
    ["summarise with scope", "high", "Within the limits of [scope], the evidence indicates that [conclusion]."],
    ["summarise by research question", "none", "Regarding [RQ1], we found [answer 1]; regarding [RQ2], [answer 2]."],
    ["summarise the argument", "none", "The argument developed here is that [thesis], supported by [evidence type]."],
    ["summarise null outcome", "none", "The study found no evidence that [claim] under [conditions]."],
  ],
  "conclusion/contribution": [
    ["state empirical contribution", "none", "Empirically, the study provides [type of evidence] from [setting] where little existed."],
    ["state theoretical contribution", "none", "Theoretically, the results refine [theory] by adding [element]."],
    ["state methodological contribution", "none", "Methodologically, we introduce [method/tool], which others can apply to [problem]."],
    ["state practical contribution", "none", "Practically, the findings give [stakeholders] a basis for [decision]."],
    ["state integrative contribution", "none", "By linking [strand A] with [strand B], the study connects bodies of work that have developed separately."],
    ["state resource contribution", "none", "The [dataset/instrument/code] produced here is available at [location] for reuse."],
    ["qualify the contribution", "medium", "While modest in scope, the study may help clarify [issue]."],
  ],
  "conclusion/future_work": [
    ["propose extension to new variables", "medium", "Future work could add [variable] to see whether it alters the relationship."],
    ["propose better measurement", "medium", "Studies using [improved measure] would give a sharper test of [claim]."],
    ["propose mechanism testing", "medium", "Experiments isolating [mechanism] may clarify why [effect] occurs."],
    ["propose larger or wider samples", "medium", "Larger and more diverse samples would permit analysis of [subgroup differences]."],
    ["propose comparative study", "medium", "Comparing [context A] with [context B] would show how far the pattern is context-specific."],
    ["propose practical trial", "medium", "A field trial of [intervention] would show whether the benefits observed here carry over to practice."],
  ],
  "conclusion/closing_statement": [
    ["state take-home message", "none", "The main lesson is that [lesson]."],
    ["call to action", "none", "[Stakeholders] now have good reason to [action]."],
    ["end with broader significance", "none", "Ultimately, understanding [topic] matters because [broader reason]."],
    ["end with an open question", "medium", "The larger question of [question] remains open, and this study offers one step towards answering it."],
    ["end with forward look", "none", "As [development] continues, evidence of this kind will be needed to guide [decisions]."],
    ["end with caution", "high", "Whatever the promise of [approach], its benefits should be verified rather than assumed."],
    ["end with a tie to the opening", "none", "Having begun with [opening scenario], we close by noting that [resolution]."],
    ["end with summary of value", "none", "In sum, [topic] merits further study, and the present results indicate where to look next."],
  ],
};

export const PHRASES: Phrase[] = [...new Set([...Object.keys(RAW), ...Object.keys(EXTRA)])].flatMap((key) => {
  const [section, move] = key.split("/") as [Section, string];
  const rows = [...(RAW[key] ?? []), ...(EXTRA[key] ?? [])];
  return rows.map(([fn, hedgingLevel, template, note], i) => ({
    id: `${section}.${move}.${String(i + 1).padStart(2, "0")}`,
    section,
    move,
    function: fn,
    template,
    hedgingLevel,
    ...(note ? { note } : {}),
  }));
});
