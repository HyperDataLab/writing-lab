/**
 * Writing bank: an original academic phrase bank of reusable sentence templates.
 * Organised by section -> rhetorical move -> function. All templates were written
 * for this project; placeholders are in [square brackets].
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
  // Methods
  { section: "methods", move: "design_overview", description: "Describe the overall research design and rationale.", viNote: "Tổng quan thiết kế: mô tả thiết kế nghiên cứu và lý do lựa chọn." },
  { section: "methods", move: "participants_data", description: "Describe sample, participants or data sources.", viNote: "Mẫu/dữ liệu: mô tả đối tượng, mẫu hoặc nguồn dữ liệu." },
  { section: "methods", move: "procedure", description: "Describe steps, instruments and materials.", viNote: "Quy trình: mô tả các bước, công cụ và vật liệu." },
  { section: "methods", move: "analysis", description: "Describe how data were analysed.", viNote: "Phân tích: mô tả cách xử lý và phân tích dữ liệu." },
  { section: "methods", move: "ethics_validity", description: "Address ethics, reliability and validity.", viNote: "Đạo đức và độ tin cậy: đạo đức nghiên cứu, độ tin cậy, độ giá trị." },
  // Results
  { section: "results", move: "orient_reader", description: "Point to tables/figures and preview the results.", viNote: "Định hướng: dẫn người đọc tới bảng/hình và giới thiệu kết quả." },
  { section: "results", move: "report_findings", description: "Report observations and statistics.", viNote: "Báo cáo kết quả: trình bày số liệu và quan sát." },
  { section: "results", move: "comment_findings", description: "Briefly comment on notable or unexpected results.", viNote: "Bình luận ngắn: nhấn mạnh kết quả đáng chú ý hoặc bất ngờ." },
  // Discussion
  { section: "discussion", move: "restate_findings", description: "Restate the main finding in relation to the aim.", viNote: "Nhắc lại phát hiện chính gắn với mục tiêu nghiên cứu." },
  { section: "discussion", move: "interpret", description: "Explain and interpret the findings.", viNote: "Diễn giải: giải thích ý nghĩa và cơ chế của kết quả." },
  { section: "discussion", move: "compare_prior_work", description: "Relate findings to previous studies.", viNote: "So sánh với nghiên cứu trước: đồng thuận hay khác biệt." },
  { section: "discussion", move: "limitations", description: "Acknowledge limitations and their consequences.", viNote: "Hạn chế: thừa nhận giới hạn và ảnh hưởng của chúng." },
  { section: "discussion", move: "implications", description: "State theoretical or practical implications.", viNote: "Hàm ý: ý nghĩa lý thuyết và thực tiễn." },
  // Conclusion
  { section: "conclusion", move: "summarise", description: "Summarise what the study did and found.", viNote: "Tóm tắt: nghiên cứu đã làm gì và tìm thấy gì." },
  { section: "conclusion", move: "contribution", description: "State the contribution to knowledge.", viNote: "Đóng góp: giá trị mới cho tri thức/thực tiễn." },
  { section: "conclusion", move: "future_work", description: "Recommend further research.", viNote: "Hướng nghiên cứu tiếp theo: đề xuất cho tương lai." },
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
    ["report secondary result", "low", "In addition, [secondary finding] was observed for [subgroup]."],
  ],
  "abstract/implication": [
    ["state conclusion", "medium", "These findings suggest that [implication] for [audience/field]."],
    ["state practical value", "low", "The study offers [practitioners/policy makers] a basis for [action]."],
  ],
  "introduction/establish_territory": [
    ["claim centrality", "none", "[Topic] plays an increasingly important role in [field/domain]."],
    ["claim centrality with evidence", "none", "Over the past [period], [topic] has attracted considerable attention from [researchers/practitioners] [citation]."],
    ["state real-world relevance", "none", "[Problem] affects [population/sector], costing an estimated [figure] each year [citation]."],
    ["make topic generalisation", "low", "It is widely recognised that [general statement about the topic] [citation]."],
    ["review prior research briefly", "none", "Previous work has examined [aspect 1], [aspect 2] and [aspect 3] [citations]."],
    ["define key concept", "none", "In this paper, [term] refers to [definition], following [author] [citation]."],
  ],
  "introduction/establish_niche": [
    ["indicate gap", "low", "However, few studies have investigated [specific aspect] in [context]."],
    ["indicate gap strongly", "none", "To date, no study has systematically compared [A] and [B] under [condition]."],
    ["counter-claim", "medium", "While [prior claim] is well established, it remains unclear whether it holds for [new context]."],
    ["raise a question", "none", "A key unanswered question is how [process] influences [outcome]."],
    ["note conflicting evidence", "low", "Findings on [topic] remain inconsistent: some studies report [result A] [citation], whereas others report [result B] [citation]."],
    ["note methodological gap", "low", "Most existing studies rely on [method/data], which limits [what can be concluded]."],
    ["continue a tradition", "none", "Building on [author]'s work on [topic], there is a need to extend the analysis to [new area]."],
  ],
  "introduction/occupy_niche": [
    ["state aim", "none", "The aim of this study is to [aim]."],
    ["state research questions", "none", "Specifically, this paper addresses the following questions: (1) [RQ1]; (2) [RQ2]."],
    ["state hypothesis", "none", "We hypothesise that [variable A] is positively associated with [variable B]."],
    ["announce contribution", "none", "This paper makes [number] contributions. First, [contribution 1]. Second, [contribution 2]."],
    ["state value of study", "low", "By [doing X], the study provides [type of insight] that can inform [audience/practice]."],
    ["outline paper structure", "none", "The remainder of this paper is organised as follows. Section [n] reviews [topic]; Section [n] describes [methods]; Section [n] presents [results]."],
  ],
  "literature_review/summarise_sources": [
    ["report study focus", "none", "[Author] [citation] investigated [topic] using [method] and found that [finding]."],
    ["report author position", "none", "According to [author] [citation], [claim]."],
    ["report with reporting verb", "low", "[Author] [citation] argues that [claim], drawing on evidence from [source]."],
    ["summarise body of work", "none", "A substantial body of research has examined [topic], focusing mainly on [aspect] [citations]."],
    ["trace development", "none", "Early research on [topic] concentrated on [aspect]; more recent studies have shifted towards [new aspect] [citations]."],
  ],
  "literature_review/synthesise": [
    ["group similar findings", "none", "Several studies converge on the view that [shared finding] [citations]."],
    ["contrast sources", "none", "In contrast to [author A] [citation], [author B] [citation] reports that [different finding]."],
    ["identify themes", "none", "The literature can be organised into [number] main strands: [strand 1], [strand 2] and [strand 3]."],
    ["note agreement", "low", "There is broad agreement that [claim], although the size of the effect varies across studies."],
    ["note debate", "none", "The question of whether [issue] remains a matter of debate [citations]."],
  ],
  "literature_review/critique": [
    ["identify limitation of prior work", "low", "A limitation of these studies is that they [limitation], which may [consequence]."],
    ["question generalisability", "medium", "Because [study] relied on [sample/context], its conclusions may not extend to [other context]."],
    ["acknowledge strength", "none", "A notable strength of [author]'s approach is [strength]."],
    ["point to unexamined assumption", "low", "Much of this work assumes that [assumption], an assumption that has rarely been tested."],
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
    ["report inter-rater agreement", "none", "Two coders independently coded [proportion] of the data; agreement was [statistic] = [value]."],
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
    ["flag unexpected result", "low", "Contrary to expectations, [result] was observed."],
    ["state hypothesis support", "none", "These results [support/do not support] Hypothesis [n]."],
    ["give tentative comment", "medium", "This pattern may reflect [possible reason], which is examined further in the Discussion."],
  ],
  "discussion/restate_findings": [
    ["restate aim and main finding", "none", "This study set out to [aim]. The main finding is that [finding]."],
    ["answer research question", "low", "In answer to [RQ], the results indicate that [answer]."],
    ["summarise pattern", "none", "Taken together, the results show a consistent pattern of [pattern]."],
  ],
  "discussion/interpret": [
    ["offer explanation", "medium", "One possible explanation for this result is that [explanation]."],
    ["offer alternative explanation", "high", "Alternatively, the effect might be attributable to [alternative factor]."],
    ["propose mechanism", "medium", "This finding is consistent with a mechanism in which [mechanism]."],
    ["interpret unexpected result", "medium", "The unexpected [result] could be due to [reason], although this requires further testing."],
    ["state confidence cautiously", "high", "It is conceivable that [claim], but the present data do not allow firm conclusions."],
    ["state confident interpretation", "low", "The data strongly indicate that [interpretation]."],
  ],
  "discussion/compare_prior_work": [
    ["confirm prior findings", "none", "This result is in line with [author] [citation], who also found that [finding]."],
    ["extend prior findings", "low", "These findings extend earlier work [citation] by showing that [new aspect]."],
    ["contradict prior findings", "none", "In contrast to [author] [citation], we found no evidence that [claim]."],
    ["explain discrepancy", "medium", "The discrepancy with [author] [citation] may stem from differences in [sample/method/context]."],
    ["partial agreement", "low", "Our results partly agree with [citation]: [aspect A] was replicated, whereas [aspect B] was not."],
    ["first to show", "low", "To the best of our knowledge, this is the first study to [novel contribution]."],
  ],
  "discussion/limitations": [
    ["introduce limitations", "none", "Several limitations of this study should be acknowledged."],
    ["sample limitation", "low", "The sample was limited to [population/context], which may restrict the generalisability of the findings."],
    ["design limitation", "none", "Because the design was [cross-sectional/observational], causal relationships cannot be inferred."],
    ["measurement limitation", "low", "[Variable] was measured by [self-report/proxy], which may have introduced [bias]."],
    ["mitigate limitation", "low", "Although [limitation], [mitigating factor] reduces the likelihood that this affected the main results."],
    ["link limitation to future work", "none", "Future studies could address this limitation by [approach]."],
  ],
  "discussion/implications": [
    ["theoretical implication", "medium", "These findings suggest that [theory/model] should take [factor] into account."],
    ["practical implication", "low", "For [practitioners/organisations], the results point to the value of [action]."],
    ["policy implication", "medium", "Policy makers may wish to consider [policy action] in light of [finding]."],
    ["methodological implication", "low", "Methodologically, the study shows that [method] can be applied to [new context]."],
  ],
  "conclusion/summarise": [
    ["summarise study", "none", "This paper has examined [topic] using [method] in [context]."],
    ["summarise key findings", "none", "The study found that [finding 1] and that [finding 2]."],
    ["return to aim", "none", "Returning to the question posed at the outset, it is now possible to state that [answer]."],
  ],
  "conclusion/contribution": [
    ["state contribution", "none", "The study contributes to [field] by [contribution]."],
    ["state significance", "low", "These results add to a growing body of evidence that [claim]."],
    ["state novelty", "none", "Unlike previous work, this study [distinctive feature]."],
  ],
  "conclusion/future_work": [
    ["recommend further research", "none", "Further research is needed to [goal]."],
    ["suggest specific study", "low", "A [longitudinal/experimental] study could establish whether [relationship] holds over time."],
    ["suggest new context", "none", "It would be worthwhile to replicate this study in [other context/population]."],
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

export const PHRASES: Phrase[] = Object.entries(RAW).flatMap(([key, rows]) => {
  const [section, move] = key.split("/") as [Section, string];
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
