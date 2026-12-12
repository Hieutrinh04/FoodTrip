"""Small helper for writing draw.io (.drawio) files by hand.

Every shape is placed at the coordinates given in each diagram's script; nothing
is laid out automatically. The output is an ordinary uncompressed draw.io file
that opens and edits in draw.io (desktop or app.diagrams.net).
"""
from xml.sax.saxutils import escape, quoteattr

FONT = 'fontFamily=Times New Roman;fontSize=18;'

# --- styles -----------------------------------------------------------------
ACTOR = 'shape=umlActor;verticalLabelPosition=bottom;verticalAlign=top;html=1;outlineConnect=0;fontStyle=1;' + FONT
USECASE = 'ellipse;whiteSpace=wrap;html=1;fillColor=#ffffff;' + FONT
SYSTEM = 'rounded=0;whiteSpace=wrap;html=1;verticalAlign=top;fontStyle=1;fillColor=none;spacingTop=6;' + FONT.replace('18', '20')
ASSOC = 'endArrow=none;html=1;rounded=0;'
GEN = 'endArrow=block;endFill=0;endSize=14;html=1;rounded=0;'
DEP = 'endArrow=open;endSize=10;dashed=1;html=1;rounded=0;' + FONT.replace('18', '16')

START = 'ellipse;html=1;fillColor=#000000;strokeColor=#000000;'
END = 'ellipse;html=1;shape=endState;fillColor=#000000;strokeColor=#000000;'
ACTION = 'rounded=1;whiteSpace=wrap;html=1;arcSize=30;fillColor=#ffffff;' + FONT
DECISION = 'rhombus;whiteSpace=wrap;html=1;fillColor=#ffffff;' + FONT.replace('18', '17')
BAR = 'html=1;fillColor=#000000;strokeColor=none;'
LANE = 'swimlane;startSize=34;html=1;fillColor=#f2f2f2;swimlaneFillColor=#ffffff;fontStyle=1;' + FONT
FLOW = 'edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;endArrow=block;endFill=1;endSize=8;' + FONT.replace('18', '17')
NOTE = 'shape=note;whiteSpace=wrap;html=1;size=14;fillColor=#ffffff;align=left;spacingLeft=6;' + FONT.replace('18', '16')

LIFELINE = 'shape=umlLifeline;perimeter=lifelinePerimeter;whiteSpace=wrap;html=1;container=0;collapsible=0;recursiveResize=0;outlineConnect=0;size=46;fillColor=#ffffff;' + FONT
LIFE_ACTOR = 'shape=umlLifeline;participant=umlActor;perimeter=lifelinePerimeter;whiteSpace=nowrap;html=1;container=0;collapsible=0;recursiveResize=0;verticalAlign=top;spacingTop=50;outlineConnect=0;size=46;fillColor=#ffffff;' + FONT
ACTIVATION = 'html=1;points=[];perimeter=orthogonalPerimeter;fillColor=#ffffff;'
MSG = 'html=1;verticalAlign=bottom;endArrow=block;endFill=1;rounded=0;' + FONT.replace('18', '17')
REPLY = 'html=1;verticalAlign=bottom;endArrow=open;dashed=1;endSize=8;rounded=0;' + FONT.replace('18', '17')
SELF = 'html=1;align=left;spacingLeft=4;endArrow=block;endFill=1;rounded=0;edgeStyle=orthogonalEdgeStyle;' + FONT.replace('18', '17')
FRAME = 'shape=umlFrame;whiteSpace=wrap;html=1;width=56;height=26;fillColor=none;' + FONT.replace('18', '17')
GUARD = 'text;html=1;align=left;verticalAlign=middle;labelBackgroundColor=#ffffff;' + FONT.replace('18', '17')

BOX = 'rounded=0;whiteSpace=wrap;html=1;fillColor=#ffffff;' + FONT
GROUP = 'rounded=1;whiteSpace=wrap;html=1;dashed=1;fillColor=none;verticalAlign=top;align=left;spacingLeft=10;spacingTop=4;fontStyle=1;arcSize=4;' + FONT
DB = 'shape=cylinder3;whiteSpace=wrap;html=1;boundedLbl=1;size=10;fillColor=#ffffff;' + FONT
LINK = 'edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;endArrow=block;endFill=1;startArrow=none;' + FONT.replace('18', '16')
LINK2 = 'edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;endArrow=block;endFill=1;startArrow=block;startFill=1;' + FONT.replace('18', '16')

ENTITY = 'swimlane;fontStyle=1;childLayout=stackLayout;horizontal=1;startSize=28;horizontalStack=0;resizeParent=1;resizeParentMax=0;resizeLast=0;collapsible=0;marginBottom=0;html=1;fillColor=#e8e8e8;swimlaneFillColor=#ffffff;' + FONT.replace('18', '17')
FIELD = 'text;strokeColor=none;fillColor=none;align=left;verticalAlign=middle;spacingLeft=6;spacingRight=4;overflow=hidden;rotatable=0;points=[[0,0.5],[1,0.5]];portConstraint=eastwest;html=1;' + FONT.replace('18', '16')
REL = 'edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;endArrow=ERmany;startArrow=ERmandOne;endFill=0;startFill=0;'


class Diagram:
    def __init__(self, name, width=1200, height=900):
        self.name, self.width, self.height = name, width, height
        self.cells = []
        self.n = 1

    def _id(self, wanted=None):
        self.n += 1
        return wanted or f'c{self.n}'

    def vertex(self, label, x, y, w, h, style, id=None, parent='1'):
        cid = self._id(id)
        self.cells.append(f'<mxCell id={quoteattr(cid)} value={quoteattr(label)} style={quoteattr(style)} vertex="1" parent={quoteattr(parent)}>'
                          f'<mxGeometry x="{x}" y="{y}" width="{w}" height="{h}" as="geometry"/></mxCell>')
        return cid

    def edge(self, src, tgt, label='', style=FLOW, points=(), exit=None, entry=None, id=None):
        """An edge between two shapes. exit/entry = (x, y) fractions on the shape."""
        cid = self._id(id)
        st = style
        if exit: st += f'exitX={exit[0]};exitY={exit[1]};exitDx=0;exitDy=0;'
        if entry: st += f'entryX={entry[0]};entryY={entry[1]};entryDx=0;entryDy=0;'
        pts = ''.join(f'<mxPoint x="{px}" y="{py}"/>' for px, py in points)
        arr = f'<Array as="points">{pts}</Array>' if points else ''
        self.cells.append(f'<mxCell id={quoteattr(cid)} value={quoteattr(label)} style={quoteattr(st)} edge="1" parent="1" source={quoteattr(src)} target={quoteattr(tgt)}>'
                          f'<mxGeometry relative="1" as="geometry">{arr}</mxGeometry></mxCell>')
        return cid

    def line(self, x1, y1, x2, y2, label='', style=MSG, points=()):
        """A free edge between two points (sequence-diagram messages)."""
        cid = self._id()
        pts = ''.join(f'<mxPoint x="{px}" y="{py}"/>' for px, py in points)
        arr = f'<Array as="points">{pts}</Array>' if points else ''
        self.cells.append(f'<mxCell id={quoteattr(cid)} value={quoteattr(label)} style={quoteattr(style)} edge="1" parent="1">'
                          f'<mxGeometry relative="1" as="geometry"><mxPoint x="{x1}" y="{y1}" as="sourcePoint"/>'
                          f'<mxPoint x="{x2}" y="{y2}" as="targetPoint"/>{arr}</mxGeometry></mxCell>')
        return cid

    def save(self, folder):
        body = ''.join(self.cells)
        xml = (f'<mxfile host="app.diagrams.net" agent="FoodTrip report" type="device">'
               f'<diagram id={quoteattr(self.name)} name={quoteattr(self.name)}>'
               f'<mxGraphModel dx="{self.width}" dy="{self.height}" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="{self.width}" pageHeight="{self.height}" math="0" shadow="0">'
               f'<root><mxCell id="0"/><mxCell id="1" parent="0"/>{body}</root></mxGraphModel></diagram></mxfile>')
        path = f'{folder}/{self.name}.drawio'
        with open(path, 'w', encoding='utf-8') as f:
            f.write(xml)
        return path


def stereo(word):
    return f'&lt;&lt;{word}&gt;&gt;'
