#ifndef __CONNECTION_MANAGER_H__
#define __CONNECTION_MANAGER_H__

#include "precomp.h"

enum PacketID
{
    ID_REJECT_NEW_HOST = ID_USER_PACKET_ENUM,
	ID_ACCEPT_NEW_HOST,
    ID_HOST_ACCEPTED,
    ID_SEND_PEER_ID,
	ID_TICK,
    ID_BEGIN_GAME,
    ID_EVENT,
};

using namespace RakNet;
using namespace std;

extern RakNet::RakPeerInterface *rakPeer;

SystemAddress ConnectBlocking(RakNet::RakPeerInterface *rakPeer, const char *hostName, const char *defaultAddress, unsigned short defaultPort);

void initConnectionManager(string serverName);

void pollConnectionManager();

void deinitConnectionManager();


#endif