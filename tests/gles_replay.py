"""Offline native GLES replay of the actual seeded game renderer.

Run from repository root:
  node tests/gles_capture.cjs | EGL_PLATFORM=surfaceless python3 tests/gles_replay.py /tmp/beluga-captures
Requires EGL/GLES3 and Pillow. No browser or user save is touched.
"""
from ctypes import *
import base64, json, os, sys
from pathlib import Path
from PIL import Image

egl=CDLL("libEGL.so.1")
gl=CDLL("libGLESv2.so.2")
def sig(lib,n,restype,*types):
    f=getattr(lib,n); f.restype=restype; f.argtypes=types; return f
display=sig(egl,"eglGetDisplay",c_void_p,c_void_p)(None)
assert display and sig(egl,"eglInitialize",c_uint,c_void_p,POINTER(c_int),POINTER(c_int))(display,None,None)
assert sig(egl,"eglBindAPI",c_uint,c_uint)(0x30a0)
config,count=c_void_p(),c_int()
attrs=(c_int*15)(0x3040,0x0040,0x3033,1,0x3024,8,0x3023,8,0x3022,8,0x3021,8,0x3025,24,0x3038)
assert sig(egl,"eglChooseConfig",c_uint,c_void_p,POINTER(c_int),POINTER(c_void_p),c_int,POINTER(c_int))(display,attrs,byref(config),1,byref(count)) and count.value==1
context=sig(egl,"eglCreateContext",c_void_p,c_void_p,c_void_p,c_void_p,POINTER(c_int))(display,config,None,(c_int*3)(0x3098,3,0x3038))
surface=sig(egl,"eglCreatePbufferSurface",c_void_p,c_void_p,c_void_p,POINTER(c_int))(display,config,(c_int*5)(0x3057,960,0x3056,540,0x3038))
assert context and surface and sig(egl,"eglMakeCurrent",c_uint,c_void_p,c_void_p,c_void_p,c_void_p)(display,surface,surface,context)
assert sig(gl,"glGetString",c_char_p,c_uint)(0x1f02)
handles={None:0}
locations={}
float_calls={"clearColor","polygonOffset","uniform1f","uniform2f","uniform3f","uniform4f"}
bound_handle={"bindBuffer":1,"bindTexture":1,"bindVertexArray":0,"bindFramebuffer":1,"useProgram":0}
out=Path(sys.argv[1]) if len(sys.argv)>1 else None
if out:out.mkdir(parents=True,exist_ok=True)
frames=[]
def bytes_arg(a):
    if a is None:return None,0
    data=base64.b64decode(a["bytes"]); buf=create_string_buffer(data)
    return buf,len(data)
def float_array(a):
    if isinstance(a,dict):
        b=base64.b64decode(a["bytes"]);return (c_float*(len(b)//4)).from_buffer_copy(b)
    return (c_float*len(a))(*a)
def check_log(kind,obj):
    status=c_int()
    get=getattr(gl,"glGet"+kind+"iv")
    get(obj,0x8b81 if kind=="Shader" else 0x8b82,byref(status))
    if not status.value:
        log=create_string_buffer(16384)
        getattr(gl,"glGet"+kind+"InfoLog")(obj,len(log),None,log)
        raise RuntimeError(log.value.decode())
calls=0
for line in sys.stdin:
    name,a,result=json.loads(line);calls+=1
    try:
        if name=="capture":
            label,w,h=a
            assert w<=960 and h<=540
            pixels=(c_ubyte*(w*h*4))()
            gl.glReadPixels(0,0,w,h,0x1908,0x1401,pixels)
            im=Image.frombytes("RGBA",(w,h),bytes(pixels)).transpose(Image.Transpose.FLIP_TOP_BOTTOM)
            alpha=im.getchannel("A")
            assert alpha.getextrema()[1]>180 and len(im.getcolors(1000) or [])!=1
            if out:
                # The game's compositor is premultiplied; preserve raw pixels
                # and create a blue-backed inspection image separately.
                im.save(out/(label+".png"))
                import numpy as np
                arr=np.asarray(im).astype(np.float32)
                bg=np.array([17,80,113] if label!="surface" else [109,150,166],dtype=np.float32)
                rgb=np.clip(arr[:,:,:3]+(1-arr[:,:,3:4]/255)*bg,0,255).astype(np.uint8)
                Image.fromarray(rgb).save(out/(label+"-view.png"))
            frames.append(label); print("Rendered",label,flush=True)
        elif name.startswith("create"):
            kind=name[6:]
            if kind in ("Program","Shader"):
                ptr=sig(gl,"glCreate"+kind,c_uint,*([c_uint] if kind=="Shader" else []))(*a)
            else:
                obj=c_uint();getattr(gl,"glGen"+kind+"s")(1,byref(obj));ptr=obj.value
            assert ptr
            handles[result]=ptr
        elif name.startswith("delete"):
            kind=name[6:];obj=c_uint(handles[a[0]])
            getattr(gl,"glDelete"+kind+"s")(1,byref(obj))
        elif name=="shaderSource":
            text=c_char_p(a[1].encode());gl.glShaderSource(handles[a[0]],1,byref(text),None)
        elif name=="attachShader":gl.glAttachShader(handles[a[0]],handles[a[1]])
        elif name in ("compileShader","linkProgram"):
            getattr(gl,"gl"+name[0].upper()+name[1:])(handles[a[0]])
        elif name in ("getShaderParameter","getProgramParameter"):
            check_log("Shader" if "Shader" in name else "Program",handles[a[0]])
        elif name=="getUniformLocation":
            locations[result]=sig(gl,"glGetUniformLocation",c_int,c_uint,c_char_p)(handles[a[0]],a[1].encode())
        elif name in bound_handle:
            i=bound_handle[name];a[i]=handles[a[i]]
            getattr(gl,"gl"+name[0].upper()+name[1:])(*a)
        elif name=="framebufferTexture2D":
            a[3]=handles[a[3]];gl.glFramebufferTexture2D(*a)
        elif name=="checkFramebufferStatus":
            assert sig(gl,"glCheckFramebufferStatus",c_uint,c_uint)(*a)==0x8cd5
        elif name=="bufferData":
            target,data,usage=a
            if isinstance(data,int):buf,size=None,data
            else:buf,size=bytes_arg(data)
            gl.glBufferData(target,c_ssize_t(size),buf,usage)
        elif name=="bufferSubData":
            target,offset,data=a;buf,size=bytes_arg(data)
            gl.glBufferSubData(target,c_ssize_t(offset),c_ssize_t(size),buf)
        elif name in ("texImage2D","texImage3D"):
            buf,_=bytes_arg(a[-1]);a[-1]=buf
            getattr(gl,"gl"+name[0].upper()+name[1:])(*a)
        elif name=="vertexAttribPointer":
            a[-1]=c_void_p(a[-1]);gl.glVertexAttribPointer(*a)
        elif name=="drawElements":
            a[-1]=c_void_p(a[-1]);gl.glDrawElements(*a)
        elif name=="drawElementsInstanced":
            a[3]=c_void_p(a[3]);gl.glDrawElementsInstanced(*a)
        elif name=="drawBuffers":
            vals=(c_uint*len(a[0]))(*a[0]);gl.glDrawBuffers(len(vals),vals)
        elif name=="uniformMatrix4fv":
            buf=float_array(a[2]);gl.glUniformMatrix4fv(locations[a[0]],len(buf)//16,a[1],buf)
        elif name=="uniformMatrix3fv":
            gl.glUniformMatrix3fv(locations[a[0]],1,a[1],float_array(a[2]))
        elif name in ("uniform3fv","uniform4fv"):
            getattr(gl,"gl"+name[0].upper()+name[1:])(locations[a[0]],1,float_array(a[1]))
        elif name in float_calls:
            if name.startswith("uniform"):a=[locations[a[0]],*map(c_float,a[1:])]
            else:a=list(map(c_float,a))
            getattr(gl,"gl"+name[0].upper()+name[1:])(*a)
        elif name=="uniform1i":gl.glUniform1i(locations[a[0]],a[1])
        else:getattr(gl,"gl"+name[0].upper()+name[1:])(*a)
        err=gl.glGetError()
        assert err==0,hex(err)
    except Exception as e:
        raise RuntimeError(f"GLES command {calls}: {name}") from e
assert frames==["lowmarket","warm-lowmarket","turn-back","surface","surf-swimming","surf-turn","surf-idle","underwater-surface","performance","terminal-night","terminal-fast","surge-warning","surge-active","maw-cross","abyssal-route","crossing-kit","south-comms","deep-east","high-west","house-0","house-1","house-2","house-3","house-4"],frames
print("Passed",calls,"native GLES commands, all framebuffers and draw calls")
