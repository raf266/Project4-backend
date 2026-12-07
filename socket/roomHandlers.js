const GameRoom = require("../models/GameRoom");
const { gameChannel, emitGameState, isPlayerIn, switchGameChannel } = require("./helpers");

const MAX_PLAYERS = 6;

function registerRoomHandlers(io, socket) {
    socket.on("room:join", async ({ code } = {}, callback) => {
        if (!code) return callback?.({ ok: false, error: "Room code required" });
        try {
            const room = await GameRoom.findOne({ code: String(code).toUpperCase() });
            if (!room) return callback?.({ ok: false, error: "Room not found" });

            if (!isPlayerIn(room, socket.user._id)) {
                if (room.status !== "waiting")
                    return callback?.({ ok: false, error: "This game has already started" });
                if (room.players.length >= MAX_PLAYERS)
                    return callback?.({ ok: false, error: "This room is full" });

                
                const updated = await GameRoom.findOneAndUpdate(
                    {
                        _id: room._id,
                        status: "waiting",
                        "players.user": { $ne: socket.user._id },
                        players: { $size: room.players.length },  
                    },
                    { $push: { players: { user: socket.user._id, turnOrder: room.players.length } } },
                    { returnDocument: "after", runValidators: true }
                );
                if (!updated)
                    return callback?.({ ok: false, error: "Room changed, please try again" });
            }

            switchGameChannel(socket, room.code); // leaves any previous game's channel
            socket.to(gameChannel(room.code)).emit("player:online", {
                userId: socket.user._id,
                username: socket.user.username,
            });
            await emitGameState(io, room.code);
            callback?.({ ok: true, code: room.code });
        } catch (err) {
            console.log(err);
            callback?.({ ok: false, error: "Could not join room" });
        }
    });
}

module.exports = registerRoomHandlers;
