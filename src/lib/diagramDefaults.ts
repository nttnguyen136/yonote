export const DEFAULT_LIVE_UML_SOURCE = `@startuml
title Live PlantUML

actor User
participant "YONOTE PWA" as App
participant "Local PlantUML" as UML

User -> App: Edit diagram source
App -> UML: Render in browser
UML --> App: SVG
App --> User: Live preview
@enduml`;

export const DEFAULT_LIVE_MERMAID_SOURCE = `flowchart LR
  User[User] --> Editor[Live Mermaid editor]
  Editor --> Renderer[Local Mermaid renderer]
  Renderer --> Preview[Live SVG preview]`;
