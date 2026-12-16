import cv2, numpy as np, json, sys
SRC=sys.argv[1] if len(sys.argv)>1 else 'scene_%s.png'
PAL={'road':'#485058','white':'#f2f2f2','yellow':'#f0c030','green':'#2ad098','blue':'#58a0f8','pink':'#f88880',
     'pfill':'#605888','pstroke':'#a078f8','orange':'#f89840','dark':'#182030','grey':'#a8b0b0','red':'#c86868','road2':'#404850'}
names=list(PAL); P=np.array([[int(PAL[k][i:i+2],16) for i in (1,3,5)] for k in names],float)
def load(n):
    a=cv2.imread(SRC%n,cv2.IMREAD_UNCHANGED).astype(float); al=a[...,3]/255; rgb=a[...,:3][...,::-1]
    semi=(al>0.02)&(al<1); un=(rgb-(1-al[...,None])*255)/np.maximum(al[...,None],1e-3); rgb[semi]=np.clip(un[semi],0,255)
    return rgb,al
def classify(rgb):
    d=((rgb[...,None,:]-P[None,None])**2).sum(-1); return d.argmin(-1)
def paths(mask,eps=0.7,up=2,minarea=6):
    m=cv2.GaussianBlur(mask.astype(np.float32),(0,0),0.9)
    m=cv2.resize(m,None,fx=up,fy=up,interpolation=cv2.INTER_CUBIC)>0.5
    cs,h=cv2.findContours(m.astype(np.uint8),cv2.RETR_CCOMP,cv2.CHAIN_APPROX_NONE)
    out=[]
    for c in cs:
        if cv2.contourArea(c)<minarea*up*up: continue
        c=cv2.approxPolyDP(c,eps*up,True).reshape(-1,2)/up
        if len(c)<3: continue
        out.append('M'+' L'.join('%.1f %.1f'%(x,y) for x,y in c)+'Z')
    return ''.join(out)
rv,av=load('olv2'); rr,ar=load('olr')
cv_=classify(rv); cr=classify(rr)
fg=(ar>0.5)|(av>0.5)
diff=(np.abs(rv-rr).sum(-1)>60)&fg
diff=cv2.dilate(diff.astype(np.uint8),np.ones((5,5),np.uint8))>0
roadlike=[names.index(k) for k in ('road','road2','pfill')]
rl_v=np.isin(cv_,roadlike)|(av<0.5); rl_r=np.isin(cr,roadlike)|(ar<0.5)
only_r=diff&~rl_r&(cr!=cv_)
only_v=diff&~(np.isin(cv_,[names.index('road'),names.index('road2')])|(av<0.5))
# the entry endpoint marker belongs to each dataset's annotation, not to the shared road
yy,xx=np.mgrid[0:rv.shape[0],0:rv.shape[1]]
disc=(((xx-736)/22.0)**2+((yy-742)/15.0)**2<=1)
white=names.index('white')
only_v=only_v|(disc&(cv_==white))
only_r=only_r|(disc&(cr==white))
L={}
L['base_road']=paths(fg,eps=1.0)
for k in ['road2','white','yellow','green','blue','grey','dark','red']:
    i=names.index(k); L['base_'+k]=paths((cr==i)&(ar>0.5)&~only_r)
for tag,cl,al,m in [('v',cv_,av,only_v),('r',cr,ar,only_r)]:
    for k in names:
        if k=='road': continue
        i=names.index(k); p=paths((cl==i)&(al>0.5)&m)
        if p: L[f'{tag}_{k}']=p
json.dump({'pal':PAL,'layers':L},open('vec.json','w'))
print({k:len(v) for k,v in L.items()})
