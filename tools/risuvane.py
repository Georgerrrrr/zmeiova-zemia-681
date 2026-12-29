# Рисува картини за началния екран: python risuvane.py задачи.txt папка. Ред: изход|ширина|височина|семе|вход.png или -|описание (английски). Моделът: HF_HUB_DISABLE_XET=1, snapshot_download('OpenVINO/FLUX.2-klein-4B-int4-ov', local_dir=папка+'/m'); пакети: openvino, openvino-genai, openvino-tokenizers, huggingface_hub, Pillow. Около 12 GB памет.
import sys, time, numpy as np, openvino as ov, openvino_genai as g
from PIL import Image
D=sys.argv[2].rstrip('/')+'/'  # папка с модела в m/ и за картините
jobs=[l.rstrip('\n').split('|') for l in open(sys.argv[1]) if l.strip()]
t=time.time(); pipes={}
def pipe(kind):
    if kind not in pipes:
        pipes.clear(); pipes[kind]=(g.Image2ImagePipeline if kind=='i' else g.Text2ImagePipeline)(D+'m','CPU'); print('зареден',round(time.time()-t),flush=True)
    return pipes[kind]
for out,w,h,seed,src,prompt in jobs:
    t0=time.time(); kw=dict(num_inference_steps=4,width=int(w),height=int(h),rng_seed=int(seed))
    if src=='-': r=pipe('t').generate(prompt,**kw)
    else:
        im=Image.open(src).convert('RGB').resize((int(w),int(h)),Image.LANCZOS); r=pipe('i').generate(prompt,ov.Tensor(np.array(im,dtype=np.uint8)[None]),**kw)
    Image.fromarray(r.data[0]).save(D+out+'.png'); print(out,round(time.time()-t0),'s',flush=True)
