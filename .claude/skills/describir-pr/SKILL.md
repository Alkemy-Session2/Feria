---
name: describir-pr
description: Genera el título y la descripción de un Pull Request de Feria Andina a partir de los cambios reales de la rama. Integración de Claude Code para /describir-pr; las instrucciones están en .agents/skills/describir-pr/SKILL.md.
argument-hint: "[rama-base]"
disable-model-invocation: true
allowed-tools: Read, Grep, Glob, Bash(git branch:*), Bash(git status:*), Bash(git fetch:*), Bash(git rev-list:*), Bash(git log:*), Bash(git diff:*)
---

Leer `.agents/skills/describir-pr/SKILL.md` completo y seguirlo al pie de la letra. Es la única fuente de las instrucciones de esta skill: este archivo solo la registra para Claude Code.

Rama base indicada por el usuario: $ARGUMENTS
