'use strict';
const {Server}=require('socket.io');
const {authUser}=require('./security');
let io=null;

function attach(server){
 if(io)throw new Error('Realtime server is already attached.');
 io=new Server(server);
 io.use((socket,next)=>{
  const origin=socket.request.headers.origin;
  if(origin){
   const host=socket.request.headers.host,forwarded=String(socket.request.headers['x-forwarded-proto']||'').split(',')[0].trim();
   const protocol=forwarded|| (socket.request.socket.encrypted?'https':'http');
   if(!host||origin!==`${protocol}://${host}`)return next(new Error('Unauthorized'));
  }
  const user=authUser(socket.request);
  if(!user)return next(new Error('Unauthorized'));
  socket.data.userId=user.id;
  socket.data.role=user.role;
  next();
 });
 io.on('connection',socket=>{
  socket.join(`user:${socket.data.userId}`);
  if(socket.data.role==='admin')socket.join('admins');
 });
 return io;
}

function emitAccountTypeChanged(userId,newRole,oldRole,changedAt){
 if(!io)throw new Error('Realtime server is not attached.');
 io.to(`user:${userId}`).emit('role:changed',{userId,newRole,oldRole,changedAt});
 io.to('admins').emit('user:role-updated',{userId,newRole});
}

module.exports={attach,emitAccountTypeChanged};
