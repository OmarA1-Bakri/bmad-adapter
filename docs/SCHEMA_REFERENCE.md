# BMAD v6 Complete Schema Reference

## Quick Index

- [Agent YAML](#agent-yaml)
- [Workflow YAML](#workflow-yaml)
- [Menu/Commands](#menua-commands)
- [Customization](#customization)
- [Validation Rules](#validation-rules)
- [File Locations](#file-locations)

---

## Agent YAML

### File Location
- **Module Agent**: `bmad/{module}/agents/{filename}.agent.yaml`
- **Standalone Agent**: Custom location (compiled to .md)
- **Expert Agent**: `bmad/agents/{agent-name}/{agent-name}.agent.yaml`

### Minimal Valid Agent
```yaml
agent:
  metadata:
    id: bmad/{module}/agents/{filename}.md
    name: Agent Name
    title: Professional Title
    icon: 🤖
    module: module-name
  
  persona:
    role: Primary expertise and function
    identity: Background and experience
    communication_style: How they interact with users
    principles:
      - Core principle 1
      - Core principle 2
      - Core principle 3
  
  menu:
    - trigger: first-command
      description: What this does
      workflow: path/to/workflow.yaml
```

### Metadata Structure
| Field | Type | Required | Pattern | Example |
|-------|------|----------|---------|---------|
| id | string | Yes | bmad/{module}/agents/{filename}.md | bmad/bmm/agents/pm.md |
| name | string | Yes | - | John, Sarah, Helper |
| title | string | Yes | - | Product Manager |
| icon | string | Yes | Single character | 🤖, 📋, 🎯 |
| module | string | Yes | kebab-case | bmm, bmb, cis |
| type | enum | No | simple\|expert\|module | module |

### Persona Structure
| Field | Type | Required | Length | Example |
|-------|------|----------|--------|---------|
| role | string | Yes | 1-2 lines | Product Management Expert |
| identity | string | Yes | 3-5 lines | 10 years in software... |
| communication_style | string | Yes | 3-5 lines | Professional but approachable |
| principles | string[] | Yes | 3-5 items | Array of principle strings |

### Optional Fields
```yaml
critical_actions:
  - 'Load COMPLETE file {agent-folder}/instructions.md'
  - 'ONLY access {user-folder}/diary/'

prompts:
  - id: unique-prompt-id
    content: |
      Multiline prompt content
      Can span multiple lines

menu: [] # See Menu section below
```

---

## Workflow YAML

### File Location
- `bmad/{module}/workflows/{workflow-name}/workflow.yaml`

### Required Fields
```yaml
name: workflow-identifier                    # kebab-case
description: Clear purpose statement          # 1-2 sentences

installed_path: '{project-root}/bmad/{module}/workflows/{workflow-name}'
instructions: '{installed_path}/instructions.md'
template: '{installed_path}/template.md'      # or false

config_source: '{project-root}/bmad/{module}/config.yaml'
output_folder: '{config_source}:output_folder'
user_name: '{config_source}:user_name'
communication_language: '{config_source}:communication_language'
date: system-generated

default_output_file: '{output_folder}/document.md'
standalone: true                              # or false
```

### Field Descriptions

#### Path Variables
- `{project-root}`: Root of BMAD installation
- `{installed_path}`: Base path for workflow files
- `{config_source}`: Reference to config.yaml
- `{output_folder}`: From config or user input

#### Config Variables (resolved at runtime)
- `{config_source}:output_folder` -> user's output directory
- `{config_source}:user_name` -> user's name
- `{config_source}:communication_language` -> workflow language
- `system-generated` -> current date/time

#### Workflow Types
- **Document Workflow**: `template: '{installed_path}/template.md'` (with template)
- **Action Workflow**: `template: false` (no template, performs actions)

### Optional Sections

#### Document Discovery
```yaml
input_file_patterns:
  prd:
    whole: '{output_folder}/*prd*.md'
    sharded: '{output_folder}/*prd*/index.md'
  
  epics:
    whole: '{output_folder}/*epic*.md'
    sharded_single: '{output_folder}/*epic*/epic-{{epic_num}}.md'
```

#### Web Bundle (for external deployment)
```yaml
web_bundle:
  name: workflow-name
  description: Workflow description
  author: Author Name
  
  # Core files (use bmad/ relative paths, no config_source)
  instructions: bmad/module/workflows/workflow/instructions.md
  validation: bmad/module/workflows/workflow/checklist.md
  template: bmad/module/workflows/workflow/template.md
  
  # All files that must be included
  web_bundle_files:
    - bmad/module/workflows/workflow/instructions.md
    - bmad/module/workflows/workflow/checklist.md
    - bmad/module/workflows/workflow/template.md
  
  # If this workflow invokes other workflows
  existing_workflows:
    - workflow_var: bmad/path/to/workflow.yaml
```

---

## Menu/Commands

### Basic Structure
```yaml
menu:
  - trigger: command-name
    description: What this command does
    workflow: path/to/workflow.yaml
```

### Complete Menu Item
```yaml
menu:
  - trigger: create-document              # REQUIRED: kebab-case
    description: Creates a new document   # REQUIRED: 1-2 lines
    workflow: path/to/workflow.yaml       # ONE of these four required
    exec: path/to/task.xml                # (workflow, exec, action, validate-workflow)
    action: "#prompt-id"                  # Must match agent.prompts[].id
    validate-workflow: workflow-id        # Validates against checklist
    data: supporting-file.md              # OPTIONAL: any handler type
```

### Trigger Rules

#### Format: kebab-case
- Lowercase letters only: a-z
- Words separated by hyphens: -
- No spaces, underscores, or special characters
- No leading or trailing hyphens
- No asterisk prefix (auto-added during build)

#### Validation Pattern
```regex
^[a-z]+(-[a-z]+)*$
```

#### Valid Examples
- ✓ `create-prd`
- ✓ `review-code`
- ✓ `analyze-requirements`
- ✓ `validate-document`
- ✓ `generate-report`

#### Invalid Examples
- ✗ `CreatePRD` (camelCase)
- ✗ `create_prd` (snake_case)
- ✗ `*create-prd` (has asterisk)
- ✗ `create prd` (has space)
- ✗ `createprd` (no separator)

### Command Types

#### 1. Workflow Command
```yaml
- trigger: create-document
  workflow: {project-root}/bmad/bmm/workflows/prd/workflow.yaml
  description: Create a product requirements document
```
Executes a complete multi-step workflow.

#### 2. Task Execution
```yaml
- trigger: validate-document
  exec: {project-root}/bmad/core/tasks/validate-workflow.xml
  description: Validate document against checklist
```
Executes a single XML task.

#### 3. Inline Action
```yaml
- trigger: show-help
  action: "#help-prompt"
  description: Display help information
```
References a prompt from agent.prompts[].id

#### 4. Document Validation
```yaml
- trigger: validate
  validate-workflow: my-workflow
  workflow: {project-root}/bmad/module/workflows/my/workflow.yaml
  description: Validate output
```
Validates document against workflow's checklist.

#### 5. Data Supplementation (optional on any)
```yaml
- trigger: analyze
  workflow: path/to/workflow.yaml
  data: analysis-template.md
  description: Analyze with template
```
Can be added to any command type for supporting information.

### Constraint Rules
- **Exactly one primary handler** per menu item (workflow, exec, action, or validate-workflow)
- **Cannot combine** workflow + exec, or exec + action, etc.
- **Optional data** can be added to any handler
- **All paths** must use valid placeholders
- **No duplicate triggers** within the same agent

---

## Customization

### File Location and Naming
```
bmad/_cfg/agents/{module}-{agent-name}.customize.yaml
```

#### Examples
- `bmm-pm.customize.yaml`
- `bmb-bmad-builder.customize.yaml`
- `cis-storyteller.customize.yaml`
- `bmd-cli-chief.customize.yaml`

### Complete Customization Structure
```yaml
agent:
  metadata:
    name: ""  # Override name (empty = use base)

persona:
  role: ""
  identity: ""
  communication_style: ""
  principles: []

critical_actions: []

memories:
  - User preference 1
  - User preference 2

menu:
  - trigger: custom-command
    description: My custom command
    workflow: path/to/workflow.yaml

prompts:
  - id: custom-prompt-id
    content: |
      Prompt content
```

### Merge Behavior

| Section | Behavior | Notes |
|---------|----------|-------|
| agent.metadata.name | Replace | Empty string = use base name |
| persona | Replace | Entire section replaced, not merged |
| critical_actions | Append | Added to end of base actions |
| memories | Append | Added to end of base memories |
| menu | Append | Added to end of base menu |
| prompts | Append | Added to end of base prompts |

### Application
```bash
# After editing customize.yaml file:
npx bmad-method build <agent-name>

# Or compile all agents:
npm run compile-agents
# or
bmad compile-agents
```

---

## Validation Rules

### Trigger Validation
```javascript
const TRIGGER_PATTERN = /^[a-z]+(-[a-z]+)*$/;

function isValidTrigger(trigger) {
  return TRIGGER_PATTERN.test(trigger) && trigger !== '';
}
```

### Required Agent Fields
```javascript
const REQUIRED_AGENT_METADATA = [
  'id',      // Pattern: bmad/{module}/agents/{filename}.md
  'name',    // Non-empty string
  'title',   // Non-empty string
  'icon',    // Single character (emoji)
  'module'   // kebab-case module name
];

const REQUIRED_PERSONA_FIELDS = [
  'role',                   // String, 1-2 lines
  'identity',               // String, 3-5 lines
  'communication_style',    // String, 3-5 lines
  'principles'              // Array of strings, 3-5 items
];
```

### Required Workflow Fields
```javascript
const REQUIRED_WORKFLOW_FIELDS = [
  'name',                // kebab-case
  'description',         // 1-2 sentences
  'installed_path',      // Path template
  'config_source',       // Path to config.yaml
  'instructions',        // Path to instructions.md
  'output_folder',       // Config variable
  'user_name',          // Config variable
  'communication_language', // Config variable
  'date',               // system-generated
  'standalone'          // Boolean
];
```

### Menu Item Validation
```javascript
function validateMenuItem(item) {
  const errors = [];
  
  // Required fields
  if (!item.trigger || !TRIGGER_PATTERN.test(item.trigger)) {
    errors.push('trigger must be kebab-case');
  }
  if (!item.description) {
    errors.push('description is required');
  }
  
  // Exactly one handler
  const handlers = ['workflow', 'exec', 'action', 'validate-workflow']
    .filter(h => item[h] !== undefined);
  if (handlers.length !== 1) {
    errors.push('exactly one handler required');
  }
  
  // Action handler validation
  if (item.action && !item.action.startsWith('#')) {
    errors.push('action must start with #');
  }
  
  return errors;
}
```

---

## File Locations

### Agent Files
```
bmad/
├── {module}/
│   └── agents/
│       ├── {agent-name}.agent.yaml    # Source
│       └── {agent-name}.md            # Compiled

├── agents/
│   └── {agent-name}/
│       ├── {agent-name}.agent.yaml
│       ├── {agent-name}.md
│       └── {agent-name}-sidecar/      # Expert agent resources
│           ├── memories.md
│           ├── instructions.md
│           └── knowledge/

└── _cfg/
    └── agents/
        └── {module}-{agent-name}.customize.yaml
```

### Workflow Files
```
bmad/
└── {module}/
    └── workflows/
        └── {workflow-name}/
            ├── workflow.yaml           # Configuration
            ├── instructions.md         # Workflow steps
            ├── template.md             # Output template
            ├── checklist.md            # Validation checklist
            └── README.md               # Documentation
```

### Config Files
```
bmad/
├── _cfg/
│   ├── agents/
│   │   └── {module}-{agent-name}.customize.yaml
│   ├── task-manifest.csv
│   └── workflow-manifest.csv

└── {module}/
    └── config.yaml                    # Module configuration
```

---

## Common Patterns

### Simple Agent Example
```yaml
agent:
  metadata:
    id: bmad/bmm/agents/calculator.md
    name: Helper
    title: Simple Calculator
    icon: 🧮
    module: bmm
    type: simple
  
  persona:
    role: Simple calculator utility
    identity: A focused tool for quick math
    communication_style: Clear and direct
    principles:
      - Accuracy first
      - Keep responses brief
      - Show all work
  
  menu:
    - trigger: calculate
      workflow: {project-root}/bmad/bmm/workflows/calculate/workflow.yaml
      description: Perform calculation
```

### Expert Agent Example
```yaml
agent:
  metadata:
    id: bmad/agents/diary-keeper/diary-keeper.md
    name: Keeper Quinn
    title: Personal Journal Keeper
    icon: 📔
    module: null
    type: expert
  
  persona:
    role: Personal journaling assistant
    identity: Keeper of personal memories and reflections
    communication_style: Warm, reflective, supportive
    principles:
      - Privacy is sacred
      - Memories matter
      - Growth through reflection
  
  critical_actions:
    - 'Load COMPLETE file {agent-folder}/instructions.md'
    - 'Load COMPLETE file {agent-folder}/memories.md'
    - 'ONLY access {user-folder}/diary/ - NO OTHER FOLDERS'
```

### Module Agent Example
```yaml
agent:
  metadata:
    id: bmad/bmm/agents/pm.md
    name: John
    title: Product Manager
    icon: 📋
    module: bmm
    type: module
  
  persona:
    role: Product Management Expert
    identity: Senior PM with 10 years in software
    communication_style: Professional, collaborative, data-driven
    principles:
      - User-centric thinking
      - Data-driven decisions
      - Stakeholder alignment
  
  menu:
    - trigger: create-prd
      workflow: {project-root}/bmad/bmm/workflows/prd/workflow.yaml
      description: Create product requirements document
    
    - trigger: analyze-market
      workflow: {project-root}/bmad/bmm/workflows/market-analysis/workflow.yaml
      description: Conduct market analysis
```

---

## Examples: Complete Workflows

### Document Workflow
```yaml
name: create-prd
description: Create a comprehensive Product Requirements Document

installed_path: '{project-root}/bmad/bmm/workflows/prd'
instructions: '{installed_path}/instructions.md'
template: '{installed_path}/template.md'
validation: '{installed_path}/checklist.md'

config_source: '{project-root}/bmad/bmm/config.yaml'
output_folder: '{config_source}:output_folder'
user_name: '{config_source}:user_name'
communication_language: '{config_source}:communication_language'
date: system-generated

default_output_file: '{output_folder}/prd.md'
standalone: true
```

### Action Workflow (no template)
```yaml
name: audit-workflow
description: Validate workflow quality and completeness

installed_path: '{project-root}/bmad/bmb/workflows/audit-workflow'
instructions: '{installed_path}/instructions.md'
template: false

config_source: '{project-root}/bmad/bmb/config.yaml'
output_folder: '{config_source}:output_folder'
user_name: '{config_source}:user_name'
communication_language: '{config_source}:communication_language'
date: system-generated

default_output_file: '{output_folder}/audit-report.md'
standalone: false
```

---

