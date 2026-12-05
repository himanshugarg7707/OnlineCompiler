from PIL import Image,ImageDraw
from pathlib import Path
import pdfplumber,zipfile
root=Path('/Users/himanshugarg/Documents/Work/CU/OnlineCompiler')
files=sorted((root/'tmp/pdfs/phase3').glob('report-*.png'))
print('Rendered:',len(files))
for start in range(0,len(files),8):
    canvas=Image.new('RGB',(1200,900),'#cbd5df'); d=ImageDraw.Draw(canvas)
    for j,f in enumerate(files[start:start+8]):
        im=Image.open(f); im.thumbnail((290,420)); x=(j%4)*300+5; y=(j//4)*450+20
        canvas.paste(im,(x,y)); d.text((x,y-15),f.stem,fill='black')
    canvas.save(root/'tmp/pdfs/phase3'/f'contact-{start//8+1}.png')
pdf=pdfplumber.open(root/'output/pdf/phase3/2510992793_phase3.pdf')
bad=[]
for i,p in enumerate(pdf.pages,1):
    for c in p.chars:
        if c['x0']<40 or c['x1']>555 or c['top']<35 or c['bottom']>820:
            bad.append((i,c['text'],round(c['x0'],1),round(c['top'],1)))
print('Text outside page content bounds:',bad[:20],'; total=',len(bad))
assert not bad
out=root/'output/pdf/phase3'
with zipfile.ZipFile(root/'output/pdf/2510992793_phase3_submission.zip','w',zipfile.ZIP_DEFLATED) as z:
    for f in sorted(out.rglob('*')):
        if f.is_file(): z.write(f,'phase3/'+str(f.relative_to(out)))
print('Packaged submission ZIP.')
