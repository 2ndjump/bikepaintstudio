import type { Lang } from '../state/uiStore';

export type I18nKey =
  | 'active'
  | 'save'
  | 'parts'
  | 'partsHint'
  | 'saddle'
  | 'cockpit'
  | 'drivetrain'
  | 'load'
  | 'pngExport'
  | 'zones'
  | 'barTape'
  | 'rims'
  | 'hasLayers'
  | 'dividers'
  | 'addDivider'
  | 'addDividerShape'
  | 'dividerShapeLabel'
  | 'dividersEmpty'
  | 'dividerLabel'
  | 'dividerEdit'
  | 'dividerEditing'
  | 'dividerSoftness'
  | 'dividerPatternNone'
  | 'palette'
  | 'removeColor'
  | 'paletteEmpty'
  | 'recentColors'
  | 'paintFinish'
  | 'baseColor'
  | 'finishMatte'
  | 'finishSatin'
  | 'finishGlossy'
  | 'finishMetallic'
  | 'finishChameleon'
  | 'layers'
  | 'addColor'
  | 'addPattern'
  | 'addImage'
  | 'addText'
  | 'addShape'
  | 'shapeRectangle'
  | 'shapeTriangle'
  | 'shapeCircle'
  | 'shapeDiamond'
  | 'shapePentagon'
  | 'shapeHexagon'
  | 'shapeStar'
  | 'shapeHeart'
  | 'shapeRing'
  | 'shapeCross'
  | 'shapeArrow'
  | 'shapeLightning'
  | 'shapeChevron'
  | 'shapeWave'
  | 'shapeBlob'
  | 'height'
  | 'tooltipVisibility'
  | 'tooltipExpand'
  | 'tooltipCollapse'
  | 'tooltipMoveUp'
  | 'tooltipMoveDown'
  | 'tooltipDelete'
  | 'layerShow'
  | 'layerHide'
  | 'layerDuplicate'
  | 'layerGroup'
  | 'layerFinish'
  | 'finishInherit'
  | 'layerRepeat'
  | 'layerFill'
  | 'layerDrag'
  | 'layerAdvanced'
  | 'layerDividerHint'
  | 'layerOptions'
  | 'blend'
  | 'opacity'
  | 'rimGeometry'
  | 'depth'
  | 'width'
  | 'spokes'
  | 'sidewalls'
  | 'sidewallBlack'
  | 'layerRepeatHint'
  | 'classic'
  | 'sidewallBrown'
  | 'sidewallYellow'
  | 'sidewallCustom'
  | 'sidewallCustomHint'
  | 'tireLabel'
  | 'tireLabelNone'
  | 'tireLabelModel'
  | 'tireLabelMaker'
  | 'tireLabelSize'
  | 'tireLabelPressure'
  | 'pattern'
  | 'patternHexagons'
  | 'patternStripes'
  | 'patternCarbon'
  | 'color'
  | 'background'
  | 'scale'
  | 'scaleX'
  | 'scaleY'
  | 'rotation'
  | 'rotationX'
  | 'rotationY'
  | 'rotationShort'
  | 'intensity'
  | 'brightness'
  | 'contrast'
  | 'saturation'
  | 'text'
  | 'textBold'
  | 'textItalic'
  | 'textUnderline'
  | 'textStrikethrough'
  | 'outline'
  | 'size'
  | 'letterRotation'
  | 'letterSpacing'
  | 'backgroundLabel'
  | 'undo'
  | 'redo'
  | 'hueShift'
  | 'dodge'
  | 'burn'
  | 'levelsShadows'
  | 'levelsMidtones'
  | 'levelsHighlights'
  | 'levels'
  | 'addDistortion'
  | 'distortionKind'
  | 'distortionGaussian'
  | 'distortionDirectional'
  | 'distortionMotion'
  | 'effectNone'
  | 'amount'
  | 'angle'
  | 'patternSmoke'
  | 'patternThread'
  | 'patternSplashes'
  | 'patternTopo'
  | 'patternMarble'
  | 'patternVoronoi'
  | 'patternCamo'
  | 'patternDigiCamo'
  | 'patternCircuit'
  | 'patternMesh'
  | 'patternForged'
  | 'patternDots'
  | 'patternChecker'
  | 'patternDashes'
  | 'patternDoodles'
  | 'patternConfetti'
  | 'patternBlobs'
  | 'patternZebra'
  | 'patternContours'
  | 'patternSpeedlines'
  | 'patternSource'
  | 'patternProcedural'
  | 'patternTexture'
  | 'uploadFont'
  | 'systemFonts'
  | 'requestSystemFonts'
  | 'chameleonColorA'
  | 'chameleonColorB'
  | 'chameleonColorC'
  | 'bikeModel'
  | 'variantGravel'
  | 'variantRoad'
  | 'variantClassic'
  | 'variantAero'
  | 'modeFrame'
  | 'modeWheels'
  | 'wheelFront'
  | 'wheelRear'
  | 'wheel'
  | 'copyToRear'
  | 'copyToFront'
  | 'rimGeometryBoth'
  | 'spinPause'
  | 'spinPlay'
  | 'dragToTurn'
  | 'turnHintMouse'
  | 'loading'
  | 'turnHintTouch'
  | 'spinSpeed'
  | 'handleScale'
  | 'handleStretch'
  | 'handleRotate'
  | 'shape'
  | 'image'
  | 'layerEditHint'
  | 'layerName'
  | 'zoneClickHint'
  | 'tour'
  | 'tourClose'
  | 'tourBack'
  | 'tourNext'
  | 'tourDone'
  | 'tourView'
  | 'tourViewMouse'
  | 'tourViewTouch'
  | 'tourTemplates'
  | 'tourPaint'
  | 'tourPaintText'
  | 'tourZones'
  | 'tourZonesText'
  | 'tourDividers'
  | 'tourLayers'
  | 'tourWheels'
  | 'tourParts'
  | 'tourSave'
  | 'sheetMenu'
  | 'sheetAll'
  | 'sheetFrame'
  | 'sheetWheels'
  | 'sheetBusy'
  | 'sheetError'
  | 'sheetFile'
  | 'sheetTitle'
  | 'sheetColors'
  | 'sheetColorNote'
  | 'sheetFlip'
  | 'sheetImageColors'
  | 'sheetDividerLine'
  | 'sheetDividerShape'
  | 'sheetDetails'
  | 'sheetMatte'
  | 'sheetSatin'
  | 'sheetGlossy'
  | 'sheetMetallic'
  | 'sheetChameleon'
  | 'viewRight'
  | 'viewLeft'
  | 'viewFrontSide'
  | 'viewRearSide'
  | 'viewFront'
  | 'viewRear'
  | 'viewTop'
  | 'viewBottom'
  | 'viewUpperHalf'
  | 'viewLowerHalf'
  | 'startTagline'
  | 'startStudio'
  | 'startOver'
  | 'startOverHint'
  | 'startOverWheelsHint'
  | 'startOverAsk'
  | 'startOverFrame'
  | 'startOverAll'
  | 'templates'
  | 'more'
  | 'templatesHint'
  | 'templatesWheelHint'
  | 'catRacy'
  | 'catAggressive'
  | 'catArtistic'
  | 'catHeritage'
  | 'catClean'
  | 'catChameleon'
  | 'catAll';

const STRINGS: Record<I18nKey, Record<Lang, string>> = {
  active: { de: 'Aktiv', en: 'Active' },
  save: { de: 'Speichern', en: 'Save' },
  parts: { de: 'Anbauteile', en: 'Add-on parts' },
  partsHint: { de: 'Anbauteile ein- und ausblenden', en: 'Show or hide add-on parts' },
  saddle: { de: 'Sattel', en: 'Saddle' },
  cockpit: { de: 'Lenker', en: 'Handlebar' },
  drivetrain: { de: 'Antrieb', en: 'Drivetrain' },
  load: { de: 'Laden', en: 'Load' },
  pngExport: { de: 'PNG Export', en: 'Export PNG' },
  zones: { de: 'Zonen', en: 'Zones' },
  barTape: { de: 'Lenkerband', en: 'Bar tape' },
  rims: { de: 'Felgen', en: 'Rims' },
  dividers: { de: 'Divider', en: 'Dividers' },
  addDivider: { de: 'Divider hinzufügen', en: 'Add divider' },
  addDividerShape: { de: 'Form hinzufügen', en: 'Add shape' },
  dividerShapeLabel: { de: 'Form', en: 'Shape' },
  dividersEmpty: { de: 'Kein Divider', en: 'No dividers' },
  dividerLabel: { de: 'Divider', en: 'Divider' },
  dividerEdit: { de: 'Linie bearbeiten', en: 'Edit line' },
  dividerEditing: { de: 'Griffe im Bild ziehen', en: 'Drag the handles' },
  dividerSoftness: { de: 'Weichzeichnen', en: 'Feather' },
  dividerPatternNone: { de: 'Kein Muster', en: 'No pattern' },
  hasLayers: { de: 'Ebenen vorhanden', en: 'Has layers' },
  palette: { de: 'Palette', en: 'Palette' },
  removeColor: { de: 'Entfernen', en: 'Remove' },
  recentColors: { de: 'Zuletzt genutzt', en: 'Recently used' },
  paletteEmpty: { de: 'Noch keine Farben', en: 'No colours yet' },
  paintFinish: { de: 'Lack-Finish', en: 'Paint Finish' },
  baseColor: { de: 'Grundfarbe', en: 'Base Color' },
  finishMatte: { de: 'Matt', en: 'Matte' },
  finishSatin: { de: 'Seidenmatt', en: 'Satin' },
  finishGlossy: { de: 'Glanz', en: 'Glossy' },
  finishMetallic: { de: 'Metallic', en: 'Metallic' },
  finishChameleon: { de: 'Chamäleon', en: 'Chameleon' },
  layers: { de: 'Ebenen', en: 'Layers' },
  addColor: { de: '+ Farbe', en: '+ Color' },
  addPattern: { de: '+ Muster', en: '+ Pattern' },
  addImage: { de: '+ Bild', en: '+ Image' },
  addText: { de: '+ Text', en: '+ Text' },
  addShape: { de: '+ Form', en: '+ Shape' },
  shapeRectangle: { de: 'Rechteck', en: 'Rectangle' },
  shapeTriangle: { de: 'Dreieck', en: 'Triangle' },
  shapeCircle: { de: 'Kreis', en: 'Circle' },
  shapeDiamond: { de: 'Raute', en: 'Diamond' },
  shapePentagon: { de: 'Fünfeck', en: 'Pentagon' },
  shapeHexagon: { de: 'Sechseck', en: 'Hexagon' },
  shapeStar: { de: 'Stern', en: 'Star' },
  shapeHeart: { de: 'Herz', en: 'Heart' },
  shapeRing: { de: 'Ring', en: 'Ring' },
  shapeCross: { de: 'Kreuz', en: 'Cross' },
  shapeArrow: { de: 'Pfeil', en: 'Arrow' },
  shapeLightning: { de: 'Blitz', en: 'Lightning' },
  shapeChevron: { de: 'Chevron', en: 'Chevron' },
  shapeWave: { de: 'Welle', en: 'Wave' },
  shapeBlob: { de: 'Klecks', en: 'Blob' },
  height: { de: 'Höhe', en: 'Height' },
  tooltipVisibility: { de: 'Sichtbarkeit', en: 'Visibility' },
  tooltipExpand: { de: 'Aufklappen', en: 'Expand' },
  tooltipCollapse: { de: 'Zuklappen', en: 'Collapse' },
  tooltipMoveUp: { de: 'Nach oben', en: 'Move up' },
  tooltipMoveDown: { de: 'Nach unten', en: 'Move down' },
  tooltipDelete: { de: 'Löschen', en: 'Delete' },
  layerShow: { de: 'Einblenden', en: 'Show' },
  layerHide: { de: 'Ausblenden', en: 'Hide' },
  layerDuplicate: { de: 'Duplizieren', en: 'Duplicate' },
  layerGroup: { de: 'Mit Ebene darunter gruppieren', en: 'Group with layer below' },
  layerFinish: { de: 'Finish', en: 'Finish' },
  finishInherit: { de: 'Wie Lack', en: 'As paint' },
  layerRepeat: { de: 'Wiederholen', en: 'Repeat' },
  layerRepeatHint: { de: 'Wiederholt alle Texte, Formen und Bilder gleichmäßig um das ganze Rad', en: 'Repeats all texts, shapes and images evenly around the whole wheel' },
  layerFill: { de: 'Muster in der Ebene', en: 'Pattern inside' },
  layerAdvanced: { de: 'Erweiterte Einstellungen', en: 'Advanced settings' },
  layerDrag: { de: 'Ziehen zum Verschieben', en: 'Drag to reorder' },
  layerDividerHint: {
    de: 'Hier liegen die Divider: Ebenen darüber bleiben sichtbar, Ebenen darunter werden von ihnen übermalt.',
    en: 'The dividers sit here: layers above stay on top, layers below are painted over by them.',
  },
  layerOptions: { de: 'Optionen', en: 'Options' },
  blend: { de: 'Mischmodus', en: 'Blend' },
  opacity: { de: 'Deckkraft', en: 'Opacity' },
  rimGeometry: { de: 'Felgen-Geometrie', en: 'Rim Geometry' },
  depth: { de: 'Tiefe', en: 'Depth' },
  width: { de: 'Breite', en: 'Width' },
  spokes: { de: 'Speichen', en: 'Spokes' },
  sidewalls: { de: 'Reifenflanken', en: 'Tyre sidewalls' },
  sidewallBlack: { de: 'Schwarz', en: 'Black' },
  sidewallBrown: { de: 'Braun', en: 'Brown' },
  sidewallYellow: { de: 'Gelb', en: 'Yellow' },
  sidewallCustom: { de: 'Eigene', en: 'Custom' },
  sidewallCustomHint: { de: 'Eigene Farbe', en: 'Custom colour' },
  classic: { de: 'Klassisch', en: 'Classic' },
  tireLabel: { de: 'Beschriftung', en: 'Lettering' },
  tireLabelNone: { de: 'Ohne', en: 'None' },
  tireLabelModel: { de: 'Modell', en: 'Model' },
  tireLabelMaker: { de: 'Hersteller', en: 'Maker' },
  tireLabelSize: { de: 'Größe und Bauart', en: 'Size and construction' },
  tireLabelPressure: { de: 'Luftdruck', en: 'Pressure' },
  pattern: { de: 'Muster', en: 'Pattern' },
  patternHexagons: { de: 'Hexagons', en: 'Hexagons' },
  patternStripes: { de: 'Streifen', en: 'Stripes' },
  patternCarbon: { de: 'Carbon', en: 'Carbon' },
  color: { de: 'Farbe', en: 'Color' },
  background: { de: 'Hintergrund', en: 'Background' },
  scale: { de: 'Scale', en: 'Scale' },
  scaleX: { de: 'Scale X', en: 'Scale X' },
  scaleY: { de: 'Scale Y', en: 'Scale Y' },
  rotation: { de: 'Rotation', en: 'Rotation' },
  rotationX: { de: 'Rotation X', en: 'Rotation X' },
  rotationY: { de: 'Rotation Y', en: 'Rotation Y' },
  rotationShort: { de: 'Rot', en: 'Rot' },
  intensity: { de: 'Intensität', en: 'Intensity' },
  brightness: { de: 'Helligkeit', en: 'Brightness' },
  contrast: { de: 'Kontrast', en: 'Contrast' },
  saturation: { de: 'Sättig.', en: 'Sat.' },
  text: { de: 'Text', en: 'Text' },
  textBold: { de: 'Fett', en: 'Bold' },
  textItalic: { de: 'Kursiv', en: 'Italic' },
  textUnderline: { de: 'Unterstrichen', en: 'Underline' },
  textStrikethrough: { de: 'Durchgestrichen', en: 'Strikethrough' },
  outline: { de: 'Outline', en: 'Outline' },
  size: { de: 'Größe', en: 'Size' },
  letterRotation: { de: 'Buchstaben-Rotation', en: 'Letter rotation' },
  letterSpacing: { de: 'Zeichenabstand', en: 'Letter spacing' },
  backgroundLabel: { de: 'Hintergrund', en: 'Background' },
  undo: { de: 'Rückgängig (Strg+Z)', en: 'Undo (Ctrl+Z)' },
  redo: { de: 'Wiederholen (Strg+Umschalt+Z)', en: 'Redo (Ctrl+Shift+Z)' },
  hueShift: { de: 'Farbton', en: 'Hue' },
  dodge: { de: 'Dodge', en: 'Dodge' },
  burn: { de: 'Burn', en: 'Burn' },
  levelsShadows: { de: 'Schatten', en: 'Shadows' },
  levelsMidtones: { de: 'Mitten', en: 'Midtones' },
  levelsHighlights: { de: 'Lichter', en: 'Highlights' },
  levels: { de: 'Tonwerte', en: 'Levels' },
  addDistortion: { de: '+ Effekt', en: '+ Effect' },
  distortionKind: { de: 'Effekt', en: 'Effect' },
  distortionGaussian: { de: 'Weichzeichnen', en: 'Gaussian Blur' },
  distortionDirectional: { de: 'Richtungs-Blur', en: 'Directional Blur' },
  distortionMotion: { de: 'Bewegungs-Blur', en: 'Motion Blur' },
  effectNone: { de: 'Kein', en: 'None' },
  amount: { de: 'Stärke', en: 'Amount' },
  angle: { de: 'Winkel', en: 'Angle' },
  patternSmoke: { de: 'Rauch', en: 'Smoke' },
  patternThread: { de: 'Fäden', en: 'Thread' },
  patternSplashes: { de: 'Splashes', en: 'Splashes' },
  patternTopo: { de: 'Höhenlinien', en: 'Topographic' },
  patternMarble: { de: 'Marmor', en: 'Marble' },
  patternVoronoi: { de: 'Craquelé', en: 'Voronoi' },
  patternCamo: { de: 'Camouflage', en: 'Camo' },
  patternDigiCamo: { de: 'Digital-Camo', en: 'Digital camo' },
  patternCircuit: { de: 'Circuit', en: 'Circuit' },
  patternMesh: { de: 'Gitter', en: 'Mesh' },
  patternForged: { de: 'Forged Carbon', en: 'Forged Carbon' },
  patternDots: { de: 'Punkte', en: 'Dots' },
  patternChecker: { de: 'Schachbrett', en: 'Checkerboard' },
  patternDashes: { de: 'Lichtstriche', en: 'Light dashes' },
  patternDoodles: { de: 'Kritzeleien', en: 'Doodles' },
  patternConfetti: { de: 'Konfetti', en: 'Confetti' },
  patternBlobs: { de: 'Kleckse', en: 'Blobs' },
  patternZebra: { de: 'Zebra', en: 'Zebra' },
  patternContours: { de: 'Konturlinien', en: 'Contour lines' },
  patternSpeedlines: { de: 'Speedlines', en: 'Speed lines' },
  patternSource: { de: 'Quelle', en: 'Source' },
  patternProcedural: { de: 'Procedural', en: 'Procedural' },
  patternTexture: { de: 'Textur', en: 'Texture' },
  uploadFont: { de: 'Font laden', en: 'Upload Font' },
  systemFonts: { de: 'System', en: 'System' },
  requestSystemFonts: { de: 'System-Fonts', en: 'System Fonts' },
  chameleonColorA: { de: 'Farbe A', en: 'Color A' },
  chameleonColorB: { de: 'Farbe B', en: 'Color B' },
  chameleonColorC: { de: 'Farbe C', en: 'Color C' },
  bikeModel: { de: 'Modell', en: 'Model' },
  variantGravel: { de: 'Gravel', en: 'Gravel' },
  variantRoad: { de: 'Rennrad', en: 'Road' },
  variantClassic: { de: 'Klassisch', en: 'Classic' },
  variantAero: { de: 'Aero', en: 'Aero' },
  modeFrame: { de: 'Rahmen', en: 'Frame' },
  modeWheels: { de: 'Laufräder', en: 'Wheels' },
  wheelFront: { de: 'Vorderrad', en: 'Front wheel' },
  wheelRear: { de: 'Hinterrad', en: 'Rear wheel' },
  wheel: { de: 'Laufrad', en: 'Wheel' },
  copyToRear: { de: 'Design aufs Hinterrad kopieren', en: 'Copy design to rear wheel' },
  copyToFront: { de: 'Design aufs Vorderrad kopieren', en: 'Copy design to front wheel' },
  rimGeometryBoth: { de: 'Gilt für beide Laufräder', en: 'Applies to both wheels' },
  spinPause: { de: 'Pause', en: 'Pause' },
  spinPlay: { de: 'Drehen', en: 'Spin' },
  dragToTurn: { de: 'Ziehen zum Drehen', en: 'Drag to turn' },
  loading: { de: 'Lädt …', en: 'Loading …' },
  turnHintMouse: { de: 'Rechte Maustaste ziehen: Rad drehen', en: 'Right-drag to turn the bike' },
  turnHintTouch: { de: 'Wischen: Rad drehen', en: 'Swipe to turn the bike' },
  spinSpeed: { de: 'Tempo', en: 'Speed' },
  handleScale: { de: 'Skalieren', en: 'Scale' },
  handleStretch: { de: 'Strecken', en: 'Stretch' },
  shape: { de: 'Form', en: 'Shape' },
  image: { de: 'Bild', en: 'Image' },
  layerEditHint: { de: 'Auf dem Modell ziehen zum Verschieben, Griffe zum Skalieren und Drehen. Pfeiltasten: fein verschieben, Strg + ←/→: fein drehen (Shift: größere Schritte).', en: 'Drag it on the model to move; use the handles to scale and rotate. Arrow keys: nudge, Ctrl + ←/→: rotate finely (Shift: bigger steps).' },
  layerName: { de: 'Name', en: 'Name' },
  zoneClickHint: { de: 'Tipp: Klicke ein Rahmenteil im Bild an, um es auszuwählen.', en: 'Tip: click a part of the frame to select it.' },
  handleRotate: { de: 'Drehen (Shift: 5°-Schritte)', en: 'Rotate (Shift: 5° steps)' },
  tour: { de: 'Kurze Tour', en: 'Quick tour' },
  tourClose: { de: 'Tour beenden', en: 'End tour' },
  tourBack: { de: 'Zurück', en: 'Back' },
  tourNext: { de: 'Weiter', en: 'Next' },
  tourDone: { de: 'Fertig', en: 'Done' },
  tourView: { de: 'Ansicht', en: 'View' },
  tourViewMouse: { de: 'Rechte Maustaste dreht, linke verschiebt, Mausrad zoomt.', en: 'Right button turns, left button moves, wheel zooms.' },
  tourViewTouch: { de: 'Ein Finger dreht, zwei Finger verschieben und zoomen.', en: 'One finger turns, two fingers move and zoom.' },
  tourTemplates: { de: 'Such dir eine aus und bau sie um. Sie ersetzt dein aktuelles Design.', en: 'Pick one and change it. It replaces your current design.' },
  tourPaint: { de: 'Farbe und Lack', en: 'Colour and finish' },
  tourPaintText: { de: 'Gilt für den ganzen Rahmen.', en: 'Applies to the whole frame.' },
  tourZones: { de: 'Einzelne Teile', en: 'Single parts' },
  tourZonesText: { de: 'Wähle ein Teil hier oder direkt am Rad. Das Farbfeld färbt nur dieses Teil.', en: 'Select a part here or on the bike. Its swatch colours only that part.' },
  tourDividers: { de: 'Färben alles unter einer Linie oder in einer Form, quer über alle Teile. Mit + anlegen, dann die Griffe am Rad ziehen.', en: 'Colour everything below a line or inside a shape, across all parts. Add one with +, then drag its handles on the bike.' },
  tourLayers: { de: 'Muster, Text, Form oder Bild auf das gewählte Teil legen und am Rad zurechtziehen.', en: 'Put a pattern, text, shape or image on the selected part, then drag it into place on the bike.' },
  tourWheels: { de: 'Hier gestaltest du die Felgen.', en: 'Design the rims here.' },
  tourParts: { de: 'Sattel, Lenker und Antrieb ein- und ausblenden.', en: 'Show or hide saddle, handlebar and drivetrain.' },
  tourSave: { de: 'Sichere dein Design hier als Datei oder exportiere ein PNG. Für den Lackierer gibt es ein PDF mit Ansichten, Farben und Finish.', en: 'Save your design as a file here, or export a PNG. For the painter there is a PDF with views, colours and finish.' },
  sheetMenu: { de: 'PDF für den Lackierer', en: 'PDF for the painter' },
  sheetAll: { de: 'Rahmen und Laufräder', en: 'Frame and wheels' },
  sheetFrame: { de: 'Nur Rahmen', en: 'Frame only' },
  sheetWheels: { de: 'Nur Laufräder', en: 'Wheels only' },
  sheetBusy: { de: 'PDF wird erstellt', en: 'Creating the PDF' },
  sheetError: { de: 'Das PDF konnte nicht erstellt werden.', en: 'The PDF could not be created.' },
  sheetFile: { de: 'lackierblatt', en: 'paint-sheet' },
  sheetTitle: { de: 'Lackierblatt', en: 'Paint sheet' },
  sheetColors: { de: 'Farbübersicht', en: 'Colour overview' },
  sheetColorNote: { de: 'HEX und RGB sind Bildschirmfarben. Die Farben immer individuell mit dem Lackierer abstimmen.', en: 'HEX and RGB are screen colours. Always agree the colours individually with the painter.' },
  sheetFlip: { de: 'Farbwechsel', en: 'Colour flip' },
  sheetImageColors: { de: 'Farben siehe Ansichten', en: 'colours: see the views' },
  sheetDividerLine: { de: 'Divider, alles unter einer Linie', en: 'Divider, everything below a line' },
  sheetDividerShape: { de: 'Divider, alles in einer Form', en: 'Divider, everything inside a shape' },
  sheetDetails: { de: 'Details', en: 'Details' },
  sheetMatte: { de: 'Matter Klarlack, kein Glanz.', en: 'Matte clear coat, no gloss.' },
  sheetSatin: { de: 'Seidenmatter Klarlack, weicher Glanz.', en: 'Satin clear coat, soft sheen.' },
  sheetGlossy: { de: 'Hochglänzender Klarlack.', en: 'High-gloss clear coat.' },
  sheetMetallic: { de: 'Metallic-Basislack mit hochglänzendem Klarlack.', en: 'Metallic base coat under a high-gloss clear coat.' },
  sheetChameleon: { de: 'Effektlack, die Farbe wechselt mit dem Blickwinkel. Die Grundfarbe darunter bestimmt die Helligkeit.', en: 'Effect paint, the colour changes with the viewing angle. The base colour underneath sets how light it is.' },
  viewRight: { de: 'Rechts', en: 'Right' },
  viewLeft: { de: 'Links', en: 'Left' },
  viewFrontSide: { de: 'Schräg von vorn', en: 'Front three-quarter' },
  viewRearSide: { de: 'Schräg von hinten', en: 'Rear three-quarter' },
  viewFront: { de: 'Vorn', en: 'Front' },
  viewRear: { de: 'Hinten', en: 'Rear' },
  viewTop: { de: 'Oben', en: 'Top' },
  viewBottom: { de: 'Unten', en: 'Bottom' },
  viewUpperHalf: { de: 'Rechts, Ausschnitt oben', en: 'Right, upper section' },
  viewLowerHalf: { de: 'Rechts, Ausschnitt unten', en: 'Right, lower section' },
  startTagline: { de: 'Gestalte die Lackierung deines Rads in 3D.', en: 'Design your bike’s paint job in 3D.' },
  startStudio: { de: 'Studio starten', en: 'Start the studio' },
  startOver: { de: 'Neu starten', en: 'Start over' },
  startOverHint: { de: 'Rahmen neu beginnen, auf Wunsch mit Laufrädern (Strg+Z macht es rückgängig).', en: 'Start the frame over, with the wheels if you like (Ctrl+Z undoes it).' },
  startOverWheelsHint: { de: 'Setzt nur die Laufräder zurück (Strg+Z macht es rückgängig).', en: 'Resets only the wheels (Ctrl+Z undoes it).' },
  startOverAsk: { de: 'Laufräder auch zurücksetzen?', en: 'Reset the wheels too?' },
  startOverFrame: { de: 'Nein, nur den Rahmen', en: 'No, only the frame' },
  startOverAll: { de: 'Ja, Rahmen und Laufräder', en: 'Yes, frame and wheels' },
  templates: { de: 'Vorlagen', en: 'Templates' },
  more: { de: 'Mehr', en: 'More' },
  templatesHint: { de: 'Ersetzt das aktuelle Design (Strg+Z macht es rückgängig).', en: 'Replaces the current design (Ctrl+Z undoes it).' },
  templatesWheelHint: { de: 'Übernimmt nur die Laufräder dieser Vorlage (Strg+Z macht es rückgängig).', en: 'Takes only the wheels of this template (Ctrl+Z undoes it).' },
  catRacy: { de: 'Racy', en: 'Racy' },
  catAggressive: { de: 'Aggressiv', en: 'Aggressive' },
  catArtistic: { de: 'Künstlerisch', en: 'Artistic' },
  catHeritage: { de: 'Klassisch', en: 'Heritage' },
  catClean: { de: 'Clean', en: 'Clean' },
  catChameleon: { de: 'Chamäleon', en: 'Chameleon' },
  catAll: { de: 'Alle', en: 'All' },
};

export function translate(key: I18nKey, lang: Lang): string {
  return STRINGS[key][lang];
}
