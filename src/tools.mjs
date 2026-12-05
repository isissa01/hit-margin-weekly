// "Top tools studios ask for": a curated dictionary of software and skills, counted against open job descriptions.
// Counts are computed at build time from data/jobs.json, so every number on the tools pages comes from the current board.
//
// Matching rules:
// - Each tool counts at most once per job (title + description, as plain text).
// - Ambiguous names are matched case-sensitively and/or only in tool-like context
//   (e.g. "Unity" never matches "community", "Git" never matches "digital", "Go" only as "Golang" or in a language list).
// - Paragraphs repeated across most of one company's postings (the "About us" boilerplate) are stripped first, so an
//   engine maker's company blurb doesn't count as every one of its jobs asking for its engine.
import { decodeEntities } from './ats.mjs';

const LANGS = String.raw`(?:Java|Python|Rust|C\+\+|C#|Kotlin|Scala|Node\.js|TypeScript|JavaScript|Ruby|Elixir|Erlang)`;

/** @type {{id:string,name:string,site:string,kind:string,patterns:RegExp[],strip?:RegExp[]}[]} */
export const TOOLS = [
    // ---- Game engines ---------------------------------------------------------------
    { id: 'unreal', name: 'Unreal Engine', site: 'https://www.unrealengine.com/', kind: 'engine', patterns: [/\bUnreal\b/i, /\bUE[45]\b/] },
    { id: 'unity', name: 'Unity', site: 'https://unity.com/', kind: 'engine', patterns: [/\bUnity(?:3D)?\b(?! (?:of|in|and diversity|is strength)\b| \(AI\) Gateway)/] },
    { id: 'godot', name: 'Godot', site: 'https://godotengine.org/', kind: 'engine', patterns: [/\bGodot\b/] },
    { id: 'roblox-studio', name: 'Roblox Studio', site: 'https://create.roblox.com/', kind: 'engine', patterns: [/\bRoblox Studio\b/i] },
    { id: 'cryengine', name: 'CRYENGINE', site: 'https://www.cryengine.com/', kind: 'engine', patterns: [/\bCryEngine\b/i] },
    { id: 'gamemaker', name: 'GameMaker', site: 'https://gamemaker.io/', kind: 'engine', patterns: [/\bGame ?Maker(?: Studio)?\b/] },
    { id: 'o3de', name: 'O3DE', site: 'https://o3de.org/', kind: 'engine', patterns: [/\bO3DE\b|\bLumberyard\b/] },

    // ---- 3D -------------------------------------------------------------------------
    { id: 'maya', name: 'Autodesk Maya', site: 'https://www.autodesk.com/products/maya/', kind: '3d', patterns: [/\bMaya\b(?! (?:Angelou|Rudolph|Hawke)\b)/] },
    { id: '3dsmax', name: '3ds Max', site: 'https://www.autodesk.com/products/3ds-max/', kind: '3d', patterns: [/\b3ds ?Max\b|\b3D Studio Max\b|\bMax\/Maya\b|\bMaya\/Max\b/i] },
    { id: 'blender', name: 'Blender', site: 'https://www.blender.org/', kind: '3d', patterns: [/\bBlender\b/] },
    { id: 'houdini', name: 'Houdini', site: 'https://www.sidefx.com/products/houdini/', kind: '3d', patterns: [/\bHoudini\b/i] },
    { id: 'zbrush', name: 'ZBrush', site: 'https://www.maxon.net/zbrush', kind: '3d', patterns: [/\bZ-?Brush\b/i] },
    { id: 'c4d', name: 'Cinema 4D', site: 'https://www.maxon.net/cinema-4d', kind: '3d', patterns: [/\bCinema ?4D\b|\bC4D\b/i] },
    { id: 'motionbuilder', name: 'MotionBuilder', site: 'https://www.autodesk.com/products/motionbuilder/', kind: '3d', patterns: [/\bMotion ?Builder\b/i] },
    { id: 'substance-painter', name: 'Substance 3D Painter', site: 'https://www.adobe.com/products/substance3d/apps/painter.html', kind: '3d',
        // Bare "Substance" only when capitalised and not followed by abuse/use/Designer (legal boilerplate says "substance abuse").
        patterns: [/\bSubstance (?:3D )?Painter\b/i, /\bSubstance\b(?! (?:3D )?(?:abuse|use|misuse|Designer|Sampler|Stager)\b)(?=\s*(?:[,/)]|and\b|or\b|$))/] },
    { id: 'substance-designer', name: 'Substance 3D Designer', site: 'https://www.adobe.com/products/substance3d/apps/designer.html', kind: '3d', patterns: [/\bSubstance (?:3D )?Designer\b/i] },
    { id: 'marvelous', name: 'Marvelous Designer', site: 'https://www.marvelousdesigner.com/', kind: '3d', patterns: [/\bMarvelous ?Designer\b/i] },
    { id: 'speedtree', name: 'SpeedTree', site: 'https://store.speedtree.com/', kind: '3d', patterns: [/\bSpeed ?Tree\b/i] },
    { id: 'mari', name: 'Mari', site: 'https://www.foundry.com/products/mari', kind: '3d', patterns: [/\bMari\b(?=\s*(?:[,/)]|and\b|or\b))|(?:Substance(?: Painter)?|ZBrush|Maya|Nuke)\s*(?:,|\/|and|or)\s*Mari\b/] },
    { id: 'marmoset', name: 'Marmoset Toolbag', site: 'https://marmoset.co/toolbag/', kind: '3d', patterns: [/\bMarmoset(?: Toolbag)?\b/i] },
    { id: 'rizomuv', name: 'RizomUV', site: 'https://www.rizom-lab.com/', kind: '3d', patterns: [/\bRizom ?UV\b/i] },
    { id: 'modo', name: 'Modo', site: 'https://www.foundry.com/products/modo', kind: '3d', patterns: [/(?:Maya|Blender|3ds ?Max|Houdini)\s*(?:,|\/|and|or)\s*Modo\b|\bModo\b(?=\s*(?:,|\/)\s*(?:Maya|Blender|3ds ?Max|Houdini))/] },

    // ---- VFX, lookdev, rendering ----------------------------------------------------
    { id: 'nuke', name: 'Nuke', site: 'https://www.foundry.com/products/nuke-family/nuke', kind: 'vfx', patterns: [/\bNuke(?:X| Studio)?\b/] },
    { id: 'katana', name: 'Katana', site: 'https://www.foundry.com/products/katana', kind: 'vfx', patterns: [/\bKatana\b(?=\s*(?:[,/)]|and\b|or\b))|(?:Nuke|Houdini|Maya|RenderMan|Arnold)\s*(?:,|\/|and|or)\s*Katana\b/] },
    { id: 'renderman', name: 'RenderMan', site: 'https://renderman.pixar.com/', kind: 'vfx', patterns: [/\bRender ?Man\b/i] },
    { id: 'arnold', name: 'Arnold', site: 'https://www.autodesk.com/products/arnold/', kind: 'vfx', patterns: [/\bArnold (?:renderer|render|for Maya)\b|(?:V-?Ray|Redshift|RenderMan|Octane|Maya|Houdini|Karma)\s*(?:,|\/|and|or)\s*Arnold\b|\bArnold\s*(?:,|\/)\s*(?:V-?Ray|Redshift|RenderMan|Octane|Karma)\b/] },
    { id: 'vray', name: 'V-Ray', site: 'https://www.chaos.com/vray', kind: 'vfx', patterns: [/\bV-?Ray\b/i] },
    { id: 'redshift', name: 'Redshift (renderer)', site: 'https://www.maxon.net/redshift', kind: 'vfx', strip: [/\b(?:Amazon|AWS) Redshift\b/g],
        patterns: [/(?:V-?Ray|Arnold|Octane|RenderMan|Cinema ?4D|C4D|Houdini|Maya)\s*(?:,|\/|and|or)\s*Redshift\b|\bRedshift\s*(?:,|\/|and|or)\s*(?:V-?Ray|Arnold|Octane|RenderMan|Cinema ?4D|C4D)\b/i] },
    { id: 'octane', name: 'Octane Render', site: 'https://home.otoy.com/render/octane-render/', kind: 'vfx', patterns: [/\bOctane(?: ?Render)?\b/] },
    { id: 'embergen', name: 'EmberGen', site: 'https://jangafx.com/software/embergen/', kind: 'vfx', patterns: [/\bEmberGen\b/i] },
    { id: 'usd', name: 'OpenUSD', site: 'https://openusd.org/', kind: 'vfx', patterns: [/\bOpenUSD\b|\bUniversal Scene Description\b|\bUSD (?:pipeline|workflows?|scenes?|files?|layers?|format|stages?|assets?)\b|\bPixar'?s USD\b/] },

    // ---- 2D, UI, design -------------------------------------------------------------
    { id: 'photoshop', name: 'Adobe Photoshop', site: 'https://www.adobe.com/products/photoshop.html', kind: '2d', patterns: [/\bPhotoshop\b/i] },
    { id: 'illustrator', name: 'Adobe Illustrator', site: 'https://www.adobe.com/products/illustrator.html', kind: '2d',
        // "Illustrator" is also a job title, so only count it named as Adobe's or listed next to another design tool.
        patterns: [/\bAdobe Illustrator\b/i, /(?:Photoshop|InDesign|After Effects|Figma|Premiere|Procreate)[^.;:\n]{0,40}\bIllustrator\b(?!s)|\bIllustrator\b(?=[^.;:\n]{0,40}(?:Photoshop|InDesign|After Effects|Figma|Premiere|Procreate))/] },
    { id: 'indesign', name: 'Adobe InDesign', site: 'https://www.adobe.com/products/indesign.html', kind: '2d', patterns: [/\bInDesign\b/] },
    { id: 'creative-cloud', name: 'Adobe Creative Cloud (suite)', site: 'https://www.adobe.com/creativecloud.html', kind: '2d', patterns: [/\bAdobe (?:Creative (?:Cloud|Suite)|CC|CS\d?|Suite)\b|\bCreative Cloud\b/i] },
    { id: 'figma', name: 'Figma', site: 'https://www.figma.com/', kind: '2d', patterns: [/\bFigma\b/i] },
    { id: 'adobe-xd', name: 'Adobe XD', site: 'https://helpx.adobe.com/xd/get-started.html', kind: '2d', patterns: [/\bAdobe XD\b/i] },
    { id: 'spine', name: 'Spine', site: 'https://esotericsoftware.com/', kind: '2d', patterns: [/\bSpine ?(?:2D|Pro)\b|\bSpine\b(?=\s*(?:[,/)]|or\b|and\b)\s*(?:After Effects|Live2D|Unity|Flash|Animate|Photoshop|DragonBones))|(?:After Effects|Live2D|Unity|Flash|Animate|Photoshop|DragonBones|Toon Boom)\s*(?:,|\/|or|and)\s*Spine\b/] },
    { id: 'toonboom', name: 'Toon Boom Harmony', site: 'https://www.toonboom.com/', kind: '2d', patterns: [/\bToon ?Boom\b/i] },
    { id: 'procreate', name: 'Procreate', site: 'https://procreate.com/', kind: '2d', patterns: [/\bProcreate\b/] },
    { id: 'krita', name: 'Krita', site: 'https://krita.org/', kind: '2d', patterns: [/\bKrita\b/] },
    { id: 'aseprite', name: 'Aseprite', site: 'https://www.aseprite.org/', kind: '2d', patterns: [/\bAseprite\b/i] },
    { id: 'clipstudio', name: 'Clip Studio Paint', site: 'https://www.clipstudio.net/en/', kind: '2d', patterns: [/\bClip Studio(?: Paint)?\b/i] },
    { id: 'canva', name: 'Canva', site: 'https://www.canva.com/', kind: '2d', patterns: [/\bCanva\b/i] },
    { id: 'miro', name: 'Miro', site: 'https://miro.com/', kind: 'pm', patterns: [/\bMiro\b/] },

    // ---- Video ----------------------------------------------------------------------
    { id: 'after-effects', name: 'Adobe After Effects', site: 'https://www.adobe.com/products/aftereffects.html', kind: 'video', patterns: [/\bAfter ?Effects\b/] },
    { id: 'premiere', name: 'Adobe Premiere Pro', site: 'https://www.adobe.com/products/premiere.html', kind: 'video', patterns: [/\bPremiere Pro\b|\bAdobe Premiere\b|\bPremiere\b(?=\s*(?:,|\/)\s*(?:After Effects|Final Cut|Avid|DaVinci|Photoshop))|(?:After Effects|Final Cut(?: Pro)?|Avid|DaVinci(?: Resolve)?|Photoshop)\s*(?:,|\/|and|or)\s*Premiere\b/] },
    { id: 'resolve', name: 'DaVinci Resolve', site: 'https://www.blackmagicdesign.com/products/davinciresolve', kind: 'video', patterns: [/\bDa ?Vinci(?: Resolve)?\b/i] },
    { id: 'finalcut', name: 'Final Cut Pro', site: 'https://www.apple.com/final-cut-pro/', kind: 'video', patterns: [/\bFinal Cut(?: Pro)?\b/i] },
    { id: 'avid', name: 'Avid Media Composer', site: 'https://www.avid.com/media-composer', kind: 'video', patterns: [/\bMedia Composer\b|\bAvid\b(?=\s*(?:,|\/|and|or)\s*(?:Premiere|Final Cut|DaVinci))|(?:Premiere(?: Pro)?|Final Cut(?: Pro)?|DaVinci(?: Resolve)?)\s*(?:,|\/|and|or)\s*Avid\b/] },
    { id: 'obs', name: 'OBS Studio', site: 'https://obsproject.com/', kind: 'video', patterns: [/\bOBS(?: Studio)?\b/] },
    { id: 'frameio', name: 'Frame.io', site: 'https://frame.io/', kind: 'video', patterns: [/\bFrame\.io\b/i] },

    // ---- Audio ----------------------------------------------------------------------
    { id: 'wwise', name: 'Wwise', site: 'https://www.audiokinetic.com/en/wwise/', kind: 'audio', patterns: [/\bWwise\b/i] },
    { id: 'fmod', name: 'FMOD', site: 'https://www.fmod.com/', kind: 'audio', patterns: [/\bFMOD\b/i] },
    { id: 'protools', name: 'Pro Tools', site: 'https://www.avid.com/pro-tools', kind: 'audio', patterns: [/\bPro ?Tools\b/] },
    { id: 'reaper', name: 'REAPER', site: 'https://www.reaper.fm/', kind: 'audio', patterns: [/\bREAPER\b|(?:Pro ?Tools|Nuendo|Ableton|Cubase|Logic(?: Pro)?|Wwise|FMOD)\s*(?:,|\/|and|or)\s*Reaper\b|\bReaper\s*(?:,|\/|and|or)\s*(?:Pro ?Tools|Nuendo|Ableton|Cubase|Logic|Wwise|FMOD)/] },
    { id: 'ableton', name: 'Ableton Live', site: 'https://www.ableton.com/', kind: 'audio', patterns: [/\bAbleton\b/i] },
    { id: 'logic', name: 'Logic Pro', site: 'https://www.apple.com/logic-pro/', kind: 'audio', patterns: [/\bLogic Pro\b/] },
    { id: 'nuendo', name: 'Nuendo', site: 'https://www.steinberg.net/nuendo/', kind: 'audio', patterns: [/\bNuendo\b/i] },
    { id: 'cubase', name: 'Cubase', site: 'https://www.steinberg.net/cubase/', kind: 'audio', patterns: [/\bCubase\b/i] },
    { id: 'izotope', name: 'iZotope RX', site: 'https://www.izotope.com/', kind: 'audio', patterns: [/\biZotope\b/i] },
    { id: 'metasounds', name: 'MetaSounds', site: 'https://dev.epicgames.com/documentation/en-us/unreal-engine/metasounds-in-unreal-engine', kind: 'audio', patterns: [/\bMetaSounds?\b/] },

    // ---- Languages and dev tools ----------------------------------------------------
    { id: 'cpp', name: 'C++', site: 'https://isocpp.org/', kind: 'code', patterns: [/(?<![\w+])C\+\+(?![\w+])/i] },
    { id: 'csharp', name: 'C#', site: 'https://learn.microsoft.com/dotnet/csharp/', kind: 'code', patterns: [/(?<![\w#])C#(?![\w#])|\bC Sharp\b/i] },
    { id: 'python', name: 'Python', site: 'https://www.python.org/', kind: 'code', patterns: [/\bPython\b/i] },
    { id: 'lua', name: 'Lua / Luau', site: 'https://www.lua.org/', kind: 'code', patterns: [/\bLuau?\b|\bLUA\b/] },
    { id: 'javascript', name: 'JavaScript', site: 'https://developer.mozilla.org/docs/Web/JavaScript', kind: 'code', patterns: [/\bJavaScript\b/i] },
    { id: 'typescript', name: 'TypeScript', site: 'https://www.typescriptlang.org/', kind: 'code', patterns: [/\bTypeScript\b/i] },
    { id: 'java', name: 'Java', site: 'https://dev.java/', kind: 'code', patterns: [/\bJava\b(?!\s?Script)/] },
    { id: 'kotlin', name: 'Kotlin', site: 'https://kotlinlang.org/', kind: 'code', patterns: [/\bKotlin\b/] },
    { id: 'swift', name: 'Swift', site: 'https://www.swift.org/', kind: 'code', patterns: [/(?<!Taylor )\bSwift(?:UI)?\b(?! (?:action|response|decision)s?\b)/] },
    { id: 'go', name: 'Go (Golang)', site: 'https://go.dev/', kind: 'code', patterns: [/\bGolang\b/i, new RegExp(String.raw`\bGo\b(?=\s*(?:,|\/|or\b|and\b)\s*${LANGS})|${LANGS}\s*(?:,|\/|or|and)\s*Go\b(?![-'’]| to\b| live\b| beyond\b)`)] },
    { id: 'rust', name: 'Rust', site: 'https://www.rust-lang.org/', kind: 'code', patterns: [new RegExp(String.raw`\bRust\b(?=\s*(?:,|\/|or\b|and\b)\s*(?:Go|Golang|${LANGS}))|(?:Go|Golang|${LANGS})\s*(?:,|\/|or|and)\s*Rust\b|\bRust (?:programming|language|code|services?|developers?|engineers?)\b`)] },
    { id: 'scala', name: 'Scala', site: 'https://www.scala-lang.org/', kind: 'code', patterns: [/\bScala\b/] },
    { id: 'php', name: 'PHP', site: 'https://www.php.net/', kind: 'code', patterns: [/\bPHP\b/] },
    { id: 'ruby', name: 'Ruby', site: 'https://www.ruby-lang.org/', kind: 'code', patterns: [/\bRuby on Rails\b|\bRuby\b(?=\s*(?:,|\/|or\b|and\b)\s*(?:Python|Java|Go|PHP|Rails))|(?:Python|Java|Go|PHP|Node\.js)\s*(?:,|\/|or|and)\s*Ruby\b/] },
    { id: 'shaders', name: 'HLSL / GLSL', site: 'https://learn.microsoft.com/windows/win32/direct3dhlsl/dx-graphics-hlsl', kind: 'code', patterns: [/\b(?:HLSL|GLSL)\b/] },
    { id: 'react', name: 'React', site: 'https://react.dev/', kind: 'code', patterns: [/\bReact(?:\.js|JS| Native)?\b(?! (?:to|quickly|swiftly|appropriately|fast|calmly)\b)/] },
    { id: 'node', name: 'Node.js', site: 'https://nodejs.org/', kind: 'code', patterns: [/\bNode(?:\.js|JS)\b/i] },
    { id: 'git', name: 'Git', site: 'https://git-scm.com/', kind: 'code', patterns: [/\bGit\b(?![-.]?(?:Hub|Lab))/i] },
    { id: 'github', name: 'GitHub', site: 'https://github.com/', kind: 'code', patterns: [/\bGitHub\b/i] },
    { id: 'gitlab', name: 'GitLab', site: 'https://about.gitlab.com/', kind: 'code', patterns: [/\bGitLab\b/i] },
    { id: 'perforce', name: 'Perforce (Helix Core)', site: 'https://www.perforce.com/products/helix-core', kind: 'code', patterns: [/\bPerforce\b|\bHelix Core\b|\bP4V\b/i] },
    { id: 'plastic', name: 'Unity Version Control (Plastic SCM)', site: 'https://unity.com/solutions/version-control', kind: 'code', patterns: [/\bPlastic ?SCM\b|\bUnity Version Control\b/i] },
    { id: 'jenkins', name: 'Jenkins', site: 'https://www.jenkins.io/', kind: 'code', patterns: [/\bJenkins\b/] },
    { id: 'teamcity', name: 'TeamCity', site: 'https://www.jetbrains.com/teamcity/', kind: 'code', patterns: [/\bTeamCity\b/i] },
    { id: 'visualstudio', name: 'Visual Studio', site: 'https://visualstudio.microsoft.com/', kind: 'code', patterns: [/\bVisual Studio\b(?! Code)/] },
    { id: 'jetbrains', name: 'JetBrains IDEs (Rider, CLion)', site: 'https://www.jetbrains.com/', kind: 'code', patterns: [/\bJetBrains\b|\bCLion\b|\bJetBrains Rider\b/] },
    { id: 'kafka', name: 'Apache Kafka', site: 'https://kafka.apache.org/', kind: 'data', patterns: [/\bKafka\b(?! on the Shore)/] },
    { id: 'spark', name: 'Apache Spark', site: 'https://spark.apache.org/', kind: 'data', patterns: [/\bApache Spark\b|\bPySpark\b|\bSpark(?= ?(?:SQL|Streaming|jobs?\b|clusters?\b))|\bSpark\b(?=\s*(?:,|\/)\s*(?:Hadoop|Kafka|Flink|Hive|Airflow|Databricks|Presto|Trino|Beam))|(?:Hadoop|Kafka|Flink|Hive|Airflow|Databricks|Presto|Trino|Beam)\s*(?:,|\/|and|or)\s*Spark\b/] },
    { id: 'airflow', name: 'Apache Airflow', site: 'https://airflow.apache.org/', kind: 'data', patterns: [/\bAirflow\b/] },
    { id: 'dbt', name: 'dbt', site: 'https://www.getdbt.com/', kind: 'data', patterns: [/\bdbt\b/] },
    { id: 'selenium', name: 'Selenium', site: 'https://www.selenium.dev/', kind: 'code', patterns: [/\bSelenium\b/] },
    { id: 'appium', name: 'Appium', site: 'https://appium.io/', kind: 'code', patterns: [/\bAppium\b/i] },
    { id: 'postman', name: 'Postman', site: 'https://www.postman.com/', kind: 'code', patterns: [/\bPostman\b/] },

    // ---- Cloud, infra, live services ------------------------------------------------
    { id: 'aws', name: 'AWS', site: 'https://aws.amazon.com/', kind: 'cloud', patterns: [/\bAWS\b|\bAmazon Web Services\b/] },
    { id: 'gcp', name: 'Google Cloud', site: 'https://cloud.google.com/', kind: 'cloud', patterns: [/\bGCP\b|\bGoogle Cloud(?: Platform)?\b/] },
    { id: 'azure', name: 'Microsoft Azure', site: 'https://azure.microsoft.com/', kind: 'cloud', patterns: [/\bAzure\b/] },
    { id: 'kubernetes', name: 'Kubernetes', site: 'https://kubernetes.io/', kind: 'cloud', patterns: [/\bKubernetes\b|\bK8s\b/i] },
    { id: 'docker', name: 'Docker', site: 'https://www.docker.com/', kind: 'cloud', patterns: [/\bDocker\b/i] },
    { id: 'terraform', name: 'Terraform', site: 'https://www.terraform.io/', kind: 'cloud', patterns: [/\bTerraform\b/i] },
    { id: 'linux', name: 'Linux', site: 'https://www.kernel.org/', kind: 'cloud', patterns: [/\bLinux\b/i] },
    { id: 'datadog', name: 'Datadog', site: 'https://www.datadoghq.com/', kind: 'cloud', patterns: [/\bDatadog\b/i] },
    { id: 'grafana', name: 'Grafana', site: 'https://grafana.com/', kind: 'cloud', patterns: [/\bGrafana\b/i] },
    { id: 'prometheus', name: 'Prometheus', site: 'https://prometheus.io/', kind: 'cloud', patterns: [/\bPrometheus\b/] },
    { id: 'firebase', name: 'Firebase', site: 'https://firebase.google.com/', kind: 'cloud', patterns: [/\bFirebase\b/i] },
    { id: 'playfab', name: 'PlayFab', site: 'https://playfab.com/', kind: 'cloud', patterns: [/\bPlayFab\b/i] },
    { id: 'steamworks', name: 'Steamworks', site: 'https://partner.steamgames.com/', kind: 'cloud', patterns: [/\bSteamworks\b/i] },

    // ---- Data and analytics ---------------------------------------------------------
    { id: 'sql', name: 'SQL', site: 'https://en.wikipedia.org/wiki/SQL', kind: 'data', patterns: [/\b(?:SQL|MySQL|PostgreSQL|Postgres|T-SQL|SparkSQL|SQL Server)\b/] },
    { id: 'excel', name: 'Microsoft Excel', site: 'https://www.microsoft.com/microsoft-365/excel', kind: 'data', patterns: [/\bExcel\b(?! (?:at|in|as|with|on|under)\b)/] },
    { id: 'sheets', name: 'Google Sheets', site: 'https://workspace.google.com/products/sheets/', kind: 'data', patterns: [/\bGoogle Sheets\b/i] },
    { id: 'tableau', name: 'Tableau', site: 'https://www.tableau.com/', kind: 'data', patterns: [/\bTableau\b(?! de\b| d['’])/] },
    { id: 'looker', name: 'Looker', site: 'https://cloud.google.com/looker', kind: 'data', patterns: [/\bLooker(?: Studio)?\b/] },
    { id: 'powerbi', name: 'Power BI', site: 'https://www.microsoft.com/power-platform/products/power-bi', kind: 'data', patterns: [/\bPower ?BI\b/i] },
    { id: 'amplitude', name: 'Amplitude', site: 'https://amplitude.com/', kind: 'data', patterns: [/\bAmplitude\b(?=\s*(?:[,/)]|or\b|and\b))|(?:Mixpanel|Looker|Tableau|Google Analytics|Heap|Snowflake|Braze)\s*(?:,|\/|and|or)\s*Amplitude\b/] },
    { id: 'mixpanel', name: 'Mixpanel', site: 'https://mixpanel.com/', kind: 'data', patterns: [/\bMixpanel\b/i] },
    { id: 'unity-analytics', name: 'Unity Analytics', site: 'https://unity.com/products/unity-analytics', kind: 'data', patterns: [/\bUnity Analytics\b/i] },
    { id: 'gameanalytics', name: 'GameAnalytics', site: 'https://gameanalytics.com/', kind: 'data', patterns: [/\bGameAnalytics\b/i] },
    { id: 'ga', name: 'Google Analytics', site: 'https://marketingplatform.google.com/about/analytics/', kind: 'data', patterns: [/\bGoogle Analytics\b|\bGA4\b/] },
    { id: 'snowflake', name: 'Snowflake', site: 'https://www.snowflake.com/', kind: 'data', patterns: [/\bSnowflake\b/] },
    { id: 'bigquery', name: 'BigQuery', site: 'https://cloud.google.com/bigquery', kind: 'data', patterns: [/\bBig ?Query\b/i] },
    { id: 'databricks', name: 'Databricks', site: 'https://www.databricks.com/', kind: 'data', patterns: [/\bDatabricks\b/i] },
    { id: 'aws-redshift', name: 'Amazon Redshift', site: 'https://aws.amazon.com/redshift/', kind: 'data', patterns: [/\b(?:Amazon |AWS )?Redshift\b(?=\s*(?:[,/)]|or\b|and\b)\s*(?:Snowflake|BigQuery|Databricks|Hive|Presto|Postgres|SQL))|(?:Snowflake|BigQuery|Databricks|Hive|Presto|Postgres|S3|SQL)\s*(?:,|\/|and|or)\s*Redshift\b|\b(?:Amazon|AWS) Redshift\b/] },
    { id: 'jupyter', name: 'Jupyter', site: 'https://jupyter.org/', kind: 'data', patterns: [/\bJupyter\b/i] },
    { id: 'pandas', name: 'pandas', site: 'https://pandas.pydata.org/', kind: 'data', patterns: [/\bpandas\b(?=\s*(?:[,/)]|or\b|and\b))|\bPandas\b(?=\s*(?:,|\/)\s*(?:NumPy|scikit|Polars))|(?:NumPy|Python|scikit-learn|Polars)\s*(?:,|\/|and|or)\s*[Pp]andas\b/] },

    // ---- Marketing, growth, CRM -----------------------------------------------------
    { id: 'salesforce', name: 'Salesforce', site: 'https://www.salesforce.com/', kind: 'marketing', patterns: [/\bSalesforce\b/i] },
    { id: 'hubspot', name: 'HubSpot', site: 'https://www.hubspot.com/', kind: 'marketing', patterns: [/\bHubSpot\b/i] },
    { id: 'marketo', name: 'Marketo', site: 'https://business.adobe.com/products/marketo/adobe-marketo.html', kind: 'marketing', patterns: [/\bMarketo\b/i] },
    { id: 'braze', name: 'Braze', site: 'https://www.braze.com/', kind: 'marketing', patterns: [/\bBraze\b/] },
    { id: 'iterable', name: 'Iterable', site: 'https://iterable.com/', kind: 'marketing', patterns: [/\bIterable\b(?=\s*(?:[,/)]|or\b|and\b))|(?:Braze|Salesforce Marketing Cloud|Marketo|HubSpot|Klaviyo|Customer\.io)\s*(?:,|\/|and|or)\s*Iterable\b/] },
    { id: 'mailchimp', name: 'Mailchimp', site: 'https://mailchimp.com/', kind: 'marketing', patterns: [/\bMailchimp\b/i] },
    { id: 'google-ads', name: 'Google Ads', site: 'https://ads.google.com/', kind: 'marketing', patterns: [/\bGoogle Ads\b|\bAdWords\b|\bDV360\b|\bDisplay & Video 360\b/i] },
    { id: 'meta-ads', name: 'Meta Ads Manager', site: 'https://www.facebook.com/business/tools/ads-manager', kind: 'marketing', patterns: [/\b(?:Meta|Facebook) Ads(?: Manager)?\b|\bMeta Business (?:Suite|Manager)\b/i] },
    { id: 'appsflyer', name: 'AppsFlyer', site: 'https://www.appsflyer.com/', kind: 'marketing', patterns: [/\bAppsFlyer\b/i] },
    { id: 'sensortower', name: 'Sensor Tower', site: 'https://sensortower.com/', kind: 'marketing', patterns: [/\bSensor ?Tower\b/i] },
    { id: 'dataai', name: 'data.ai', site: 'https://www.data.ai/', kind: 'marketing', patterns: [/\bdata\.ai\b|\bApp Annie\b/i] },
    { id: 'hootsuite', name: 'Hootsuite', site: 'https://www.hootsuite.com/', kind: 'marketing', patterns: [/\bHootsuite\b/i] },
    { id: 'sproutsocial', name: 'Sprout Social', site: 'https://sproutsocial.com/', kind: 'marketing', patterns: [/\bSprout(?: Social)?\b(?=\s*(?:Social|[,/)]|or\b|and\b))/] },
    { id: 'sprinklr', name: 'Sprinklr', site: 'https://www.sprinklr.com/', kind: 'marketing', patterns: [/\bSprinklr\b/i] },
    { id: 'brandwatch', name: 'Brandwatch', site: 'https://www.brandwatch.com/', kind: 'marketing', patterns: [/\bBrandwatch\b/i] },

    // ---- Production, project management, business systems --------------------------
    { id: 'jira', name: 'Jira', site: 'https://www.atlassian.com/software/jira', kind: 'pm', patterns: [/\bJira\b/i] },
    { id: 'confluence', name: 'Confluence', site: 'https://www.atlassian.com/software/confluence', kind: 'pm', patterns: [/\bConfluence\b/] },
    { id: 'asana', name: 'Asana', site: 'https://asana.com/', kind: 'pm', patterns: [/\bAsana\b/] },
    { id: 'trello', name: 'Trello', site: 'https://trello.com/', kind: 'pm', patterns: [/\bTrello\b/i] },
    { id: 'monday', name: 'monday.com', site: 'https://monday.com/', kind: 'pm', patterns: [/\bmonday\.com\b/i] },
    { id: 'notion', name: 'Notion', site: 'https://www.notion.com/', kind: 'pm', patterns: [/\bNotion\b(?=\s*(?:[,/)]|or\b|and\b)\s*(?:Jira|Confluence|Asana|Slack|Google|Airtable|Miro|Figma|Trello|Linear))|(?:Jira|Confluence|Asana|Slack|Google Docs|Airtable|Miro|Figma|Trello|Linear)\s*(?:,|\/|and|or)\s*Notion\b/] },
    { id: 'smartsheet', name: 'Smartsheet', site: 'https://www.smartsheet.com/', kind: 'pm', patterns: [/\bSmartsheet\b/i] },
    { id: 'msproject', name: 'Microsoft Project', site: 'https://www.microsoft.com/microsoft-365/project/project-management-software', kind: 'pm', patterns: [/\bMS Project\b|\bMicrosoft Project\b/] },
    { id: 'airtable', name: 'Airtable', site: 'https://www.airtable.com/', kind: 'pm', patterns: [/\bAirtable\b/i] },
    { id: 'hansoft', name: 'Hansoft', site: 'https://www.perforce.com/products/hansoft', kind: 'pm', patterns: [/\bHansoft\b/i] },
    { id: 'shotgrid', name: 'ShotGrid (Flow Production Tracking)', site: 'https://www.autodesk.com/products/flow-production-tracking/', kind: 'pm', patterns: [/\bShot ?Grid\b|\bFlow Production Tracking\b|\bShotgun(?= Software\b)/i] },
    { id: 'ftrack', name: 'ftrack', site: 'https://www.ftrack.com/', kind: 'pm', patterns: [/\bftrack\b/i] },
    { id: 'testrail', name: 'TestRail', site: 'https://www.testrail.com/', kind: 'pm', patterns: [/\bTestRail\b/i] },
    { id: 'slack', name: 'Slack', site: 'https://slack.com/', kind: 'pm', patterns: [/\bSlack\b(?! (?:time|off)\b)/] },
    { id: 'ms-office', name: 'Microsoft Office / 365', site: 'https://www.microsoft.com/microsoft-365', kind: 'pm', patterns: [/\b(?:Microsoft|MS) Office\b|\bOffice 365\b|\bMicrosoft 365\b|\bMS Suite\b|\bMicrosoft Suite\b/i] },
    { id: 'powerpoint', name: 'Microsoft PowerPoint', site: 'https://www.microsoft.com/microsoft-365/powerpoint', kind: 'pm', patterns: [/\bPower ?Point\b/i] },
    { id: 'gworkspace', name: 'Google Workspace', site: 'https://workspace.google.com/', kind: 'pm', patterns: [/\bGoogle Workspace\b|\bG ?Suite\b|\bGoogle (?:Docs|Slides)\b/i] },
    { id: 'zendesk', name: 'Zendesk', site: 'https://www.zendesk.com/', kind: 'pm', patterns: [/\bZendesk\b/i] },
    { id: 'netsuite', name: 'NetSuite', site: 'https://www.netsuite.com/', kind: 'data', patterns: [/\bNetSuite\b/i] },
    { id: 'sap', name: 'SAP', site: 'https://www.sap.com/', kind: 'data', patterns: [/\bSAP\b/] },
    { id: 'workday', name: 'Workday', site: 'https://www.workday.com/', kind: 'pm', patterns: [/\bWorkday\b(?= (?:HCM|Financials|Adaptive|Recruiting|reports?|reporting|system|experience)\b)|\bWorkday\b(?=\s*(?:,|\/)\s*(?:Greenhouse|ADP|NetSuite|SAP|Oracle|Excel|Lattice))|(?:Greenhouse|ADP|NetSuite|SAP|Oracle|Excel|Lattice)\s*(?:,|\/|and|or)\s*Workday\b/] },
    { id: 'anaplan', name: 'Anaplan', site: 'https://www.anaplan.com/', kind: 'data', patterns: [/\bAnaplan\b/i] },

    // ---- Writing, narrative, localization ------------------------------------------
    { id: 'finaldraft', name: 'Final Draft', site: 'https://www.finaldraft.com/', kind: 'writing', patterns: [/\bFinal Draft\b/] },
    { id: 'moviemagic', name: 'Movie Magic', site: 'https://www.ep.com/movie-magic/', kind: 'writing', patterns: [/\bMovie Magic\b/i] },
    { id: 'celtx', name: 'Celtx', site: 'https://www.celtx.com/', kind: 'writing', patterns: [/\bCeltx\b/i] },
    { id: 'twine', name: 'Twine', site: 'https://twinery.org/', kind: 'writing', patterns: [/\bTwine\b/] },
    { id: 'articy', name: 'articy:draft', site: 'https://www.articy.com/', kind: 'writing', patterns: [/\barticy\b/i] },
    { id: 'yarnspinner', name: 'Yarn Spinner', site: 'https://www.yarnspinner.dev/', kind: 'writing', patterns: [/\bYarn ?Spinner\b/i] },
    { id: 'memoq', name: 'memoQ', site: 'https://www.memoq.com/', kind: 'writing', patterns: [/\bmemoQ\b/i] },
    { id: 'trados', name: 'Trados', site: 'https://www.trados.com/', kind: 'writing', patterns: [/\bTrados\b/i] },
    { id: 'smartling', name: 'Smartling', site: 'https://www.smartling.com/', kind: 'writing', patterns: [/\bSmartling\b/i] },
    { id: 'crowdin', name: 'Crowdin', site: 'https://crowdin.com/', kind: 'writing', patterns: [/\bCrowdin\b/i] },
    { id: 'xtm', name: 'XTM Cloud', site: 'https://xtm.cloud/', kind: 'writing', patterns: [/\bXTM\b/] },
    { id: 'phrase', name: 'Phrase (Memsource)', site: 'https://phrase.com/', kind: 'writing', patterns: [/\bPhrase (?:TMS|Strings)\b|\bMemsource\b/] },
];

export const KIND_LABEL = {
    engine: 'Game engine', '3d': '3D', '2d': '2D & design', audio: 'Audio', video: 'Video', code: 'Code & dev tools',
    pm: 'Production & office', data: 'Data & finance', marketing: 'Marketing', cloud: 'Cloud & infra', writing: 'Writing & loc', vfx: 'VFX & rendering',
};

// ---------------------------------------------------------------------------

const decode = (s) => decodeEntities(s).replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)));

/** Split a description into block-level paragraphs of plain text. */
function blocks(html) {
    return decode(String(html ?? '').replace(/<\/?(?:p|li|ul|ol|div|h[1-6]|br|tr|table|blockquote|section)\b[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' '))
        .replace(/[  -​]/g, ' ')
        .split(/\n+/)
        .map((s) => s.replace(/\s+/g, ' ').trim())
        .filter(Boolean);
}

/**
 * Company boilerplate ("About Epic", team blurbs, benefits, EEO statements), so a company blurb never counts as a tool ask:
 * - any paragraph in at least 40% of a company's postings (company has 4+ postings), or
 * - a long paragraph (150+ chars) shared by 4+ postings with different titles and at least 5% of the company's postings
 *   (team "What we do" blurbs). Same-title reposts in several cities don't count toward this, so a real requirement
 *   duplicated across locations is kept.
 */
function boilerplateByCompany(jobs) {
    const perCompany = new Map();
    for (const j of jobs) {
        if (!perCompany.has(j.companySlug)) perCompany.set(j.companySlug, { n: 0, freq: new Map(), titles: new Map() });
        const c = perCompany.get(j.companySlug);
        c.n++;
        for (const b of new Set(blocks(j.descriptionHtml))) {
            if (b.length <= 40) continue;
            c.freq.set(b, (c.freq.get(b) ?? 0) + 1);
            if (!c.titles.has(b)) c.titles.set(b, new Set());
            c.titles.get(b).add(j.title.toLowerCase());
        }
    }
    const out = new Map();
    for (const [slug, c] of perCompany) {
        const set = new Set();
        if (c.n >= 4) {
            for (const [b, k] of c.freq) {
                if (k / c.n >= 0.4 || (b.length >= 150 && c.titles.get(b).size >= 4 && k / c.n >= 0.05)) set.add(b);
            }
        }
        out.set(slug, set);
    }
    return out;
}

/** Plain text used for matching: title + description minus company boilerplate. */
export function jobToolText(j, boiler = new Set()) {
    return `${j.title}\n${blocks(j.descriptionHtml).filter((b) => !boiler.has(b)).join('\n')}`;
}

export function matchTools(text) {
    const hits = [];
    for (const t of TOOLS) {
        let s = text;
        for (const re of t.strip ?? []) s = s.replace(re, ' ');
        if (t.patterns.some((re) => re.test(s))) hits.push(t.id);
    }
    return hits;
}

/**
 * Count tool mentions per department.
 * Returns { overall, byCategory: { [cat]: { total, companies, tools: [{ tool, count, pct }] } }, jobTools: Map(job.id -> ids) }.
 * Only tools with >= minMentions are kept.
 */
export function computeToolStats(jobs, { minMentions = 3 } = {}) {
    const boiler = boilerplateByCompany(jobs);
    const jobTools = new Map();
    for (const j of jobs) jobTools.set(j.id, matchTools(jobToolText(j, boiler.get(j.companySlug))));
    const byId = Object.fromEntries(TOOLS.map((t) => [t.id, t]));
    const summarize = (list) => {
        const counts = new Map();
        for (const j of list) for (const id of jobTools.get(j.id)) counts.set(id, (counts.get(id) ?? 0) + 1);
        const tools = [...counts]
            .filter(([, c]) => c >= minMentions)
            .map(([id, count]) => ({ tool: byId[id], count, pct: list.length ? (count / list.length) * 100 : 0 }))
            .sort((a, b) => b.count - a.count || a.tool.name.localeCompare(b.tool.name));
        return { total: list.length, companies: new Set(list.map((j) => j.companySlug)).size, tools };
    };
    const byCategory = {};
    for (const cat of [...new Set(jobs.map((j) => j.category))]) byCategory[cat] = summarize(jobs.filter((j) => j.category === cat));
    return { overall: summarize(jobs), byCategory, jobTools, boiler };
}
