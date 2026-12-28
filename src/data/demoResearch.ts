import type { ResearchResult } from "../types/researchResult";

export const DEMO_QUERY =
  "How are multi-agent AI systems evaluated for reliability, safety, and coordination?";

export const DEMO_RESULT: ResearchResult = {
  query: DEMO_QUERY,
  generatedAt: "2025-02-20T14:30:00.000Z",
  sources: [
    {
      id: "agentbench",
      type: "paper",
      title: "AgentBench: Evaluating LLMs as Agents",
      url: "https://arxiv.org/abs/2308.03688",
      source: "arXiv",
      publishedAt: "2023-08-07T00:00:00.000Z",
      snippet:
        "AgentBench evaluates language-model agents across diverse interactive environments and shows that long-horizon reasoning, decision making, and instruction following remain substantial challenges.",
      tags: ["evaluation", "agents", "benchmark", "reliability"],
      relevance: 0.98,
      freshness: 0.52,
    },
    {
      id: "autogen-paper",
      type: "paper",
      title: "AutoGen: Enabling Next-Gen LLM Applications via Multi-Agent Conversation",
      url: "https://arxiv.org/abs/2308.08155",
      source: "arXiv",
      publishedAt: "2023-08-16T00:00:00.000Z",
      snippet:
        "AutoGen presents a framework for composing conversable agents with configurable human participation, tool use, and multi-agent interaction patterns.",
      tags: ["multi-agent", "coordination", "human-in-the-loop", "tool-use"],
      relevance: 0.96,
      freshness: 0.51,
    },
    {
      id: "camel-paper",
      type: "paper",
      title: "CAMEL: Communicative Agents for Mind Exploration of Large Scale Language Model Society",
      url: "https://arxiv.org/abs/2303.17760",
      source: "arXiv",
      publishedAt: "2023-03-31T00:00:00.000Z",
      snippet:
        "CAMEL studies role-playing communication between agents and exposes coordination issues such as role-flipping, instruction drift, and conversation termination.",
      tags: ["multi-agent", "coordination", "role-playing", "failure-modes"],
      relevance: 0.92,
      freshness: 0.46,
    },
    {
      id: "toolemu-paper",
      type: "paper",
      title: "ToolEmu: Identifying the Risks of LM Agents with an LM-Emulated Sandbox",
      url: "https://arxiv.org/abs/2309.15817",
      source: "arXiv",
      publishedAt: "2023-09-27T00:00:00.000Z",
      snippet:
        "ToolEmu evaluates risky tool-using behavior in an emulated sandbox, enabling systematic testing of failures without executing harmful real-world actions.",
      tags: ["safety", "tool-use", "evaluation", "risk"],
      relevance: 0.95,
      freshness: 0.54,
    },
    {
      id: "chatdev-paper",
      type: "paper",
      title: "ChatDev: Communicative Agents for Software Development",
      url: "https://arxiv.org/abs/2307.07924",
      source: "arXiv",
      publishedAt: "2023-07-14T00:00:00.000Z",
      snippet:
        "ChatDev uses role-specialized agents and structured communication phases to coordinate software development, illustrating both workflow decomposition and cascading-error risks.",
      tags: ["multi-agent", "coordination", "software-engineering", "workflow"],
      relevance: 0.88,
      freshness: 0.49,
    },
    {
      id: "autogen-repo",
      type: "repo",
      title: "microsoft/autogen",
      url: "https://github.com/microsoft/autogen",
      source: "GitHub",
      publishedAt: "2025-02-18T00:00:00.000Z",
      snippet:
        "A framework for building multi-agent AI applications with event-driven agents, observability hooks, extensions, and human-in-the-loop workflows.",
      tags: ["multi-agent", "observability", "framework", "human-in-the-loop"],
      relevance: 0.94,
      freshness: 0.96,
    },
    {
      id: "langgraph-repo",
      type: "repo",
      title: "langchain-ai/langgraph",
      url: "https://github.com/langchain-ai/langgraph",
      source: "GitHub",
      publishedAt: "2025-02-19T00:00:00.000Z",
      snippet:
        "A low-level orchestration framework for controllable agents with durable execution, memory, streaming, and human-in-the-loop intervention.",
      tags: ["orchestration", "observability", "human-in-the-loop", "durable-execution"],
      relevance: 0.91,
      freshness: 0.98,
    },
    {
      id: "taskweaver-repo",
      type: "repo",
      title: "microsoft/TaskWeaver",
      url: "https://github.com/microsoft/TaskWeaver",
      source: "GitHub",
      publishedAt: "2025-02-17T00:00:00.000Z",
      snippet:
        "A code-first agent framework that separates planning and execution and records structured interactions useful for inspection and debugging.",
      tags: ["planning", "tool-use", "observability", "agents"],
      relevance: 0.86,
      freshness: 0.94,
    },
  ],
  nodes: [
    {
      id: "demo-evaluation",
      label: "Agent Evaluation",
      score: 40,
      sourceCount: 4,
      sourceIds: ["agentbench", "toolemu-paper", "autogen-paper", "camel-paper"],
      summaryHint:
        "Evaluation combines benchmark task success with behavioral testing for unsafe actions, instruction drift, and failures over long interaction sequences.",
    },
    {
      id: "demo-coordination",
      label: "Coordination",
      score: 50,
      sourceCount: 5,
      sourceIds: ["agentbench", "autogen-paper", "camel-paper", "chatdev-paper", "autogen-repo"],
      summaryHint:
        "Multi-agent coordination depends on role boundaries, communication protocols, termination rules, and recovery when one agent introduces an error.",
    },
    {
      id: "demo-safety",
      label: "Safety Testing",
      score: 30,
      sourceCount: 3,
      sourceIds: ["toolemu-paper", "agentbench", "autogen-paper"],
      summaryHint:
        "Safety testing benefits from sandboxes and adversarial scenarios that reveal risky tool calls without exposing real systems to harm.",
    },
    {
      id: "demo-observability",
      label: "Observability",
      score: 30,
      sourceCount: 3,
      sourceIds: ["autogen-repo", "langgraph-repo", "taskweaver-repo"],
      summaryHint:
        "Production reliability requires structured traces of agent messages, tool calls, state transitions, failures, and human interventions.",
    },
    {
      id: "demo-human-oversight",
      label: "Human Oversight",
      score: 30,
      sourceCount: 3,
      sourceIds: ["autogen-paper", "autogen-repo", "langgraph-repo"],
      summaryHint:
        "Human approval and interruption points are recurring control mechanisms for consequential or uncertain agent actions.",
    },
    {
      id: "demo-tool-use",
      label: "Tool Use",
      score: 40,
      sourceCount: 4,
      sourceIds: ["toolemu-paper", "agentbench", "langgraph-repo", "taskweaver-repo"],
      summaryHint:
        "Tool use expands capability but creates new failure surfaces involving permissions, unsafe actions, invalid assumptions, and recovery.",
    },
  ],
  summary: {
    brief:
      "Reliable multi-agent systems need more than task-success scores. The evidence combines interactive benchmarks for long-horizon behavior [1], explicit communication and role protocols [2][3], sandboxed safety tests for risky tool use [4], and production traces with human intervention points [6][7].",
    extensive: [
      "Executive synthesis",
      "Multi-agent evaluation is moving from isolated answer accuracy toward system-level behavior: whether agents coordinate, recover from mistakes, use tools safely, and remain inspectable over long workflows [1][2][4].",
      "",
      "Major findings",
      "Interactive benchmarks reveal weaknesses that static language tests miss, particularly in long-horizon planning and decision making [1]. Role-based communication can improve decomposition, but it also introduces instruction drift, role confusion, and cascading errors [3][5]. Sandboxed tool evaluation provides a practical way to test hazardous behavior before granting access to real systems [4].",
      "",
      "Agreements and tensions",
      "The sources agree that explicit orchestration and inspectable state improve control [2][6][7]. However, framework features do not by themselves demonstrate reliability; benchmark evidence and deployment monitoring measure different parts of the problem.",
      "",
      "Practical implications",
      "A production evaluation suite should combine scenario benchmarks, adversarial tool tests, trace inspection, recovery testing, and human approval gates. Teams should measure complete workflow outcomes rather than evaluating each model call independently.",
      "",
      "Evidence limitations",
      "Most evidence is based on research benchmarks and framework demonstrations. Comparable longitudinal studies of deployed multi-agent systems, standardized coordination metrics, and independent incident datasets remain limited.",
    ].join("\n"),
  },
  intelligence: {
    usedLLM: true,
    insights: [
      {
        title: "Task success is an incomplete reliability measure",
        explanation:
          "Interactive evaluations expose planning, memory, and recovery failures that are not visible in one-shot answer benchmarks.",
        sourceIds: ["agentbench", "camel-paper"],
      },
      {
        title: "Coordination protocols create both control and fragility",
        explanation:
          "Defined roles and conversation patterns help decompose work, but errors can propagate across agents and phases.",
        sourceIds: ["autogen-paper", "camel-paper", "chatdev-paper"],
      },
      {
        title: "Tool safety should be evaluated before real access is granted",
        explanation:
          "Emulated environments make risky actions observable while containing their real-world consequences.",
        sourceIds: ["toolemu-paper", "agentbench"],
      },
      {
        title: "Production assurance depends on observability",
        explanation:
          "Durable state, structured traces, and intervention points are necessary to diagnose and recover from multi-step failures.",
        sourceIds: ["autogen-repo", "langgraph-repo", "taskweaver-repo"],
      },
    ],
    consensus: [
      "Long-horizon interactive evaluation reveals failures that static benchmarks miss.",
      "Role and communication design materially affect coordination quality.",
      "Human intervention remains important for uncertain or consequential actions.",
    ],
    gaps: [
      "There is no broadly adopted standard for measuring multi-agent coordination quality.",
      "Public evidence from long-running production deployments remains limited.",
      "Framework capabilities are often reported more frequently than independent reliability results.",
    ],
    agentRuns: [
      { id: "query-planner", name: "Research Planning Agent", role: "analysis", status: "completed", sourceCount: 3, message: "Expanded the question into focused evaluation, safety, and coordination searches." },
      { id: "arxiv", name: "arXiv Agent", role: "retrieval", status: "completed", sourceCount: 5, message: "Retrieved five relevant research papers." },
      { id: "ieee", name: "IEEE Agent", role: "retrieval", status: "skipped", sourceCount: 0, message: "IEEE retrieval was not required for this saved demonstration." },
      { id: "news", name: "News Agent", role: "retrieval", status: "completed", sourceCount: 0, message: "No news items met the evidence threshold." },
      { id: "github", name: "GitHub Agent", role: "retrieval", status: "completed", sourceCount: 3, message: "Retrieved three relevant implementation repositories." },
      { id: "huggingface", name: "Hugging Face Agent", role: "retrieval", status: "completed", sourceCount: 0, message: "No model entries met the evidence threshold." },
      { id: "knowledge-graph", name: "Knowledge Graph Agent", role: "analysis", status: "completed", sourceCount: 6, message: "Connected six concepts to their supporting evidence." },
      { id: "synthesis", name: "Synthesis & Critic Agent", role: "synthesis", status: "completed", message: "Synthesized findings, agreements, limitations, and evidence gaps." },
    ],
  },
};

export const DEMO_FOLLOW_UPS = [
  {
    question: "What are the biggest reliability gaps?",
    answer:
      "The largest gaps are the lack of standardized coordination metrics, limited evidence from long-running production deployments, and weak measurement of recovery after one agent introduces an error. Interactive benchmarks expose long-horizon failures [1], while sandbox research shows that tool-related risks need separate adversarial testing [2]. Framework observability helps diagnose incidents, but it is not a substitute for independent reliability evidence [3].",
    citationIds: ["agentbench", "toolemu-paper", "autogen-repo"],
  },
  {
    question: "How should coordination be evaluated?",
    answer:
      "Coordination should be evaluated at workflow level: successful task completion, adherence to assigned roles, communication efficiency, termination behavior, error propagation, and recovery. AgentBench provides interactive task evidence [1], while AutoGen and CAMEL show why conversation patterns and role stability need to be measured directly [2][3].",
    citationIds: ["agentbench", "autogen-paper", "camel-paper"],
  },
] as const;
