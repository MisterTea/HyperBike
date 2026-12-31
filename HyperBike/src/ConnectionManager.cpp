#include "precomp.h"

#include "ConnectionManager.h"

#include "world.h"

RakNet::RakPeerInterface *rakPeer = NULL;
bool groupMaster=false;
vector<SystemAddress> acceptedPeers;
map<SystemAddress,vector<SystemAddress> > waitingForAcceptFrom;
int lastUsedPeerID=1;
int selfPeerID=0;
int maxPeerID=4;
map<SystemAddress,int> peerIDs;
map<SystemAddress,int> deadPeerIDs;

SystemAddress ConnectBlocking(RakNet::RakPeerInterface *rakPeer, const char *hostName, const char *defaultAddress, unsigned short defaultPort)
{
    char ipAddr[64];
    {
        {
            strcpy(ipAddr, defaultAddress);
        }
    }
    if (rakPeer->Connect(ipAddr, defaultPort, 0, 0)!=RakNet::CONNECTION_ATTEMPT_STARTED)
    {
        printf("Failed connect call for %s : %d.\n", defaultAddress, int(defaultPort) );
        return RakNet::UNASSIGNED_SYSTEM_ADDRESS;
    }
    printf("Connecting to %s:%d...",ipAddr,defaultPort);
    RakNet::Packet *packet;
    while (1)
    {
        for (packet=rakPeer->Receive(); packet; rakPeer->DeallocatePacket(packet), packet=rakPeer->Receive())
        {
            if (packet->data[0]==ID_CONNECTION_REQUEST_ACCEPTED)
            {
                printf("Connected!\n");
                return packet->systemAddress;
            }
            else
            {
                printf("Failed: %d\n",int(packet->data[0]));
                return RakNet::UNASSIGNED_SYSTEM_ADDRESS;
            }
            RakSleep(100);
        }
    }
}

void initConnectionManager(string serverName)
{
    //FullyConnectedMesh2 fcm2;
    //ConnectionGraph2 cg2;
    rakPeer=RakNet::RakPeerInterface::GetInstance();
    //rakPeer->AttachPlugin(&fcm2);
    //rakPeer->AttachPlugin(&cg2);
    //fcm2.SetAutoparticipateConnections(true);
    RakNet::SocketDescriptor sd(0,0);
    peerIDs.clear();
    if(serverName.length()==0)
    {
        groupMaster=true;
        selfPeerID=1;
        sd.port = 6807;
    }
    rakPeer->Startup(512,&sd,1);
    rakPeer->SetMaximumIncomingConnections(512);
    rakPeer->SetTimeoutTime(1000,RakNet::UNASSIGNED_SYSTEM_ADDRESS);
    printf("Our guid is %s\n", rakPeer->GetGuidFromSystemAddress(RakNet::UNASSIGNED_SYSTEM_ADDRESS).ToString());
    if(serverName.length()>0)
    {
        groupMaster=false;
        selfPeerID=0;
        SystemAddress sa = ConnectBlocking(rakPeer,"",serverName.c_str(),6807);
        //Set the group master's peerID
        peerIDs[sa] = 1;
    }
}

extern void startMultiplayerGame();

void acceptPeer(SystemAddress saToAccept)
{
    if(acceptedPeers.size()>=maxPeerID-1)
    {
        //Whoops! Someone took the last spot
        rakPeer->CloseConnection(saToAccept,true);
        return;
    }

    //Accept this host
    acceptedPeers.push_back(saToAccept);
    char buf[4096];
    buf[0] = ID_HOST_ACCEPTED;
    int assignID=-1;
    for(
        map<SystemAddress,int>::iterator it = deadPeerIDs.begin();
        it != deadPeerIDs.end();
        it++
        )
    {
        if(it->first==saToAccept)
        {
            assignID = it->second;
        }
    }
    if(assignID==-1)
    {
        bool usingNextPeerID=true;
        while(usingNextPeerID)
        {
            //Peer ID's are 1-based between 1 and maxPeerID inclusive, with 1 being reserved for the server
            lastUsedPeerID = (lastUsedPeerID+1)%(maxPeerID+1);
            if(!lastUsedPeerID) lastUsedPeerID=2;
            usingNextPeerID=false;

            for(
                map<SystemAddress,int>::iterator it = peerIDs.begin();
                it != peerIDs.end();
                it++
                )
            {
                if(it->second==lastUsedPeerID)
                {
                    usingNextPeerID=true;
                    break;
                }
            }
            if(!usingNextPeerID)
            {
                //We took a dead person's ID, delete their history
                for(
                    map<SystemAddress,int>::iterator it = deadPeerIDs.begin();
                    it != deadPeerIDs.end();
                    )
                {
                    if(it->second==lastUsedPeerID)
                    {
                        map<SystemAddress,int>::iterator itold = it;
                        it++;
                        deadPeerIDs.erase(itold);
                    }
                    else
                    {
                        it++;
                    }
                }
            }
        }
        assignID = lastUsedPeerID;
        peerIDs[saToAccept] = lastUsedPeerID;
    }
    else
    {
        peerIDs[saToAccept] = assignID;
    }
    memcpy(buf+1,&assignID,sizeof(int));
    uint32_t addr = saToAccept.address.addr4.sin_addr.s_addr;
    unsigned short port = saToAccept.GetPort();
    memcpy(buf+1+sizeof(int),&addr,sizeof(uint32_t));
    memcpy(buf+1+sizeof(int)+sizeof(uint32_t),&port,sizeof(unsigned short));
    rakPeer->Send(
        buf,
        1+sizeof(int)+sizeof(uint32_t)+sizeof(unsigned short),
        HIGH_PRIORITY,
        RELIABLE_ORDERED,
        0,
        RakNet::UNASSIGNED_SYSTEM_ADDRESS,
        true
        );
}

void removePeer(RakNet::SystemAddress sa)
{
    if(groupMaster)
    {
        //Add peer to the dead peer list
        for(
            map<SystemAddress,int>::iterator it = peerIDs.begin();
            it != peerIDs.end();
            )
        {
            if(it->first==sa)
            {
                deadPeerIDs[sa] = it->second;
                map<SystemAddress,int>::iterator itold = it;
                it++;
                peerIDs.erase(itold);
            }
            else
            {
                it++;
            }
        }
        for(int a=0;a<(int)acceptedPeers.size();a++)
        {
            if(acceptedPeers[a]==sa)
            {
                acceptedPeers.erase(acceptedPeers.begin()+a);
                a--;
            }
        }
        if(waitingForAcceptFrom.find(sa)!=waitingForAcceptFrom.end())
        {
            waitingForAcceptFrom.erase(waitingForAcceptFrom.find(sa));
        }
        else
        {
            for(map<SystemAddress,vector<SystemAddress> >::iterator it = waitingForAcceptFrom.begin();
                it != waitingForAcceptFrom.end();
                )
            {
                for(int a=0;a<(int)it->second.size();a++)
                {
                    if(it->second[a]==sa)
                    {
                        it->second.erase(it->second.begin()+a);
                        a--;
                    }
                }
                if(it->second.empty())
                {
                    //A peer is now accepted because the person judging them disconnected
                    SystemAddress accpetedPeer = it->first;
                    map<SystemAddress,vector<SystemAddress> >::iterator oldit = it;
                    it++;
                    waitingForAcceptFrom.erase(oldit);
                    acceptPeer(accpetedPeer);
                }
                else
                {
                    it++;
                }
            }
        }
    }
}

void pollConnectionManager()
{
    //	PacketLogger packetLogger;
    //	rakPeer->AttachPlugin(&packetLogger);
    //	packetLogger.SetLogDirectMessages(false);

    RakNet::Packet *packet;
    {
        for (packet = rakPeer->Receive(); packet; rakPeer->DeallocatePacket(packet), packet = rakPeer->Receive())
        {
            switch (packet->data[0])
            {
            case ID_DISCONNECTION_NOTIFICATION:
                // Connection lost normally
                printf("ID_DISCONNECTION_NOTIFICATION\n");
                removePeer(packet->systemAddress);
                if(selfPeerID==0)
                {
                    printf("Disconnected because there was no slots available or because a connection could not be made between you and another peer.\n");
                }
                break;


            case ID_NEW_INCOMING_CONNECTION:
                // Somebody connected.  We have their IP now
                printf("ID_NEW_INCOMING_CONNECTION from %s. guid=%s.\n", packet->systemAddress.ToString(true), packet->guid.ToString());
                printf("EXTERNAL ID: %s\n", rakPeer->GetExternalID(packet->systemAddress).ToString(true));
                //Send packet to all other systems telling to connect if appropriate
                if(groupMaster)
                {
                    if(acceptedPeers.size()>=maxPeerID-1)
                    {
                        //Sorry, no room
                        rakPeer->CloseConnection(packet->systemAddress,true);
                    }
                    else if(acceptedPeers.size())
                    {
                        waitingForAcceptFrom[packet->systemAddress] = vector<SystemAddress>();
                        for(int a=0;a<acceptedPeers.size();a++)
                        {
                            SystemAddress sa = acceptedPeers[a];
                            waitingForAcceptFrom[packet->systemAddress].push_back(sa);
                            SystemAddress externalID = rakPeer->GetExternalID(packet->systemAddress);
                            if(sa != RakNet::UNASSIGNED_SYSTEM_ADDRESS && sa != packet->systemAddress)
                            {
                                char buf[4096];
                                buf[0] = ID_ADVERTISE_SYSTEM;
                                uint32_t addr = packet->systemAddress.address.addr4.sin_addr.s_addr;
                                unsigned short port = packet->systemAddress.GetPort();
                                memcpy(buf+1,&addr,sizeof(uint32_t));
                                memcpy(buf+1+sizeof(uint32_t),&port,sizeof(unsigned short));
                                rakPeer->Send(buf,1+sizeof(uint32_t)+sizeof(unsigned short),HIGH_PRIORITY,RELIABLE_ORDERED,0,sa,false);
                            }
                        }
                    }
                    else
                    {
                        //First client, automatically accept
                        acceptPeer(packet->systemAddress);
                    }
                }
                break;

            case ID_CONNECTION_REQUEST_ACCEPTED:
                // Somebody connected.  We have their IP now
                printf("ID_CONNECTION_REQUEST_ACCEPTED from %s. guid=%s.\n", packet->systemAddress.ToString(true), packet->guid.ToString());
                break;


            case ID_CONNECTION_LOST:
                // Couldn't deliver a reliable packet - i.e. the other system was abnormally
                // terminated
                printf("ID_CONNECTION_LOST\n");
                removePeer(packet->systemAddress);
                break;

            case ID_ADVERTISE_SYSTEM:
                {
                    SystemAddress sa;
                    sa.address.addr4.sin_family = AF_INET;
                    uint32_t addr = 0;
                    unsigned short port = 0;
                    memcpy(&addr,packet->data+1,sizeof(uint32_t));
                    memcpy(&port,packet->data+1+sizeof(uint32_t),sizeof(unsigned short));
                    sa.address.addr4.sin_addr.s_addr = addr;
                    sa.SetPortHostOrder(port);
                    SystemAddress sa2 = ConnectBlocking(rakPeer,"",sa.ToString(false),sa.GetPort());
                    if(sa2 != RakNet::UNASSIGNED_SYSTEM_ADDRESS)
                    {
                        cout << "Sending ID\n";
                        //Tell the new guy your ID
                        char buf[4096];
                        buf[0] = ID_SEND_PEER_ID;
                        memcpy(buf+1,&selfPeerID,sizeof(int));
                        rakPeer->Send(buf,1+sizeof(int),HIGH_PRIORITY,RELIABLE_ORDERED,0,sa2,false);
                    }
                    RakNetGUID guid = rakPeer->GetGuidFromSystemAddress(sa);
                    cout << sa.address.addr4.sin_addr.s_addr << ':' << sa.GetPort() << endl;
                    cout << sa2.address.addr4.sin_addr.s_addr << ':' << sa2.GetPort() << endl;
                    if(sa2==RakNet::UNASSIGNED_SYSTEM_ADDRESS)
                    {
                        //Tell the boss that you can't accept this guy
                        char buf[4096];
                        buf[0] = ID_REJECT_NEW_HOST;
                        memcpy(buf+1,&(guid.g),sizeof(uint64_t));
                        rakPeer->Send(buf,1+sizeof(uint64_t),HIGH_PRIORITY,RELIABLE_ORDERED,0,rakPeer->GetSystemAddressFromIndex(0),false);
                    }
                    else
                    {
                        //Tell the boss that you can't accept this guy
                        char buf[4096];
                        buf[0] = ID_ACCEPT_NEW_HOST;
                        memcpy(buf+1,&(guid.g),sizeof(uint64_t));
                        rakPeer->Send(buf,1+sizeof(uint64_t),HIGH_PRIORITY,RELIABLE_ORDERED,0,rakPeer->GetSystemAddressFromIndex(0),false);
                    }

                }
                break;

            case ID_ACCEPT_NEW_HOST:
                {
                    RakNetGUID guid;
                    memcpy(&(guid.g),packet->data+1,sizeof(uint64_t));
                    SystemAddress saToAccept = rakPeer->GetSystemAddressFromGuid(guid);
                    for(int a=0;a<waitingForAcceptFrom[saToAccept].size();a++)
                    {
                        if(waitingForAcceptFrom[saToAccept][a]==packet->systemAddress)
                        {
                            waitingForAcceptFrom[saToAccept].erase(waitingForAcceptFrom[saToAccept].begin()+a);
                            break;
                        }
                    }
                    if(waitingForAcceptFrom[saToAccept].empty())
                    {
                        cout << "Accepting: " << saToAccept.ToString() << endl;
                        waitingForAcceptFrom.erase(waitingForAcceptFrom.find(saToAccept));
                        acceptPeer(saToAccept);
                    }
                }
                break;

            case ID_REJECT_NEW_HOST:
                {
                    RakNetGUID guid;
                    memcpy(&(guid.g),packet->data+1,sizeof(uint64_t));
                    SystemAddress saToAccept = rakPeer->GetSystemAddressFromGuid(guid);
                    waitingForAcceptFrom.erase(waitingForAcceptFrom.find(saToAccept));
                    rakPeer->CloseConnection(saToAccept,true);
                }
                break;

            case ID_HOST_ACCEPTED:
                {
                    int peerID;
                    memcpy(&peerID,packet->data+1,sizeof(int));
                    SystemAddress sa;
                    sa.address.addr4.sin_family = AF_INET;
                    uint32_t addr = 0;
                    unsigned short port = 0;
                    memcpy(&addr,packet->data+1+sizeof(int),sizeof(uint32_t));
                    memcpy(&port,packet->data+1+sizeof(int)+sizeof(uint32_t),sizeof(unsigned short));
                    sa.address.addr4.sin_addr.s_addr = addr;
                    sa.SetPortHostOrder(port);
                    if(rakPeer->GetExternalID(packet->systemAddress)==sa)
                    {
                        //This is me, set my own ID
                        selfPeerID = peerID;
                    }
                    else
                    {
                        //This is someone else, set their ID
                        peerIDs[sa] = peerID;
                    }
                }
                break;

            case ID_SEND_PEER_ID:
                {
                    int peerID;
                    memcpy(&peerID,packet->data+1,sizeof(int));
                    cout << "Matching: " << packet->systemAddress.ToString() << " To " << peerID << endl;
                    peerIDs[packet->systemAddress] = peerID;
                }
                break;

            case ID_TICK:
                {
                    if(peerIDs.find(packet->systemAddress)==peerIDs.end())
                    {
                        printf("ID_TICK from (unknown). Address %s. guid=%s.\n", packet->systemAddress.ToString(true), packet->guid.ToString());
                    }
                    else
                    {
                        printf("ID_TICK from %d. Address %s. guid=%s.\n", peerIDs[packet->systemAddress], packet->systemAddress.ToString(true), packet->guid.ToString());
                    }
                }
                break;

            case ID_BEGIN_GAME:
                startMultiplayerGame();
                break;

            case ID_EVENT:
                {
                    WorldEvent wevent;
                    memcpy(
                        &(wevent.tick),
                        packet->data+1,
                        sizeof(int)
                        );
                    char charType;
                    memcpy(
                        &charType,
                        packet->data+1+sizeof(int),
                        sizeof(char)
                        );
                    wevent.type = (WorldEventType)charType;
                    memcpy(
                        &(wevent.bikeIndex),
                        packet->data+1+sizeof(int)+sizeof(char),
                        sizeof(int)
                        );
                    world->eventBuffers.get(wevent.tick)->push_back(wevent);
                }
                break;

            default:
                cout << "GOT PACKET: " << int(packet->data[0]) << ' ' << packet->data << endl;
            }
        }

        RakSleep(1);
        //cout << rakPeer->GetInternalID(RakNet::UNASSIGNED_SYSTEM_ADDRESS).ToString() << endl;
        //cout << rakPeer->GetExternalID(rakPeer->GetSystemAddressFromIndex(0)).ToString() << endl;
        //cout << endl;
        for (int i=0; i < 32; i++)
        {
            //if (rakPeer->GetInternalID(RakNet::UNASSIGNED_SYSTEM_ADDRESS,0).port!=60000+i)
            //rakPeer->AdvertiseSystem("255.255.255.255", 60000+i, 0,0,0);
        }
    }

}

void deinitConnectionManager()
{
    RakNet::RakPeerInterface::DestroyInstance(rakPeer);
}

int main_zzzz(int argc, char **argv)
{
    string serverName="";
    if(argc==1)
    {
        serverName="127.0.0.1";
    }
    initConnectionManager(serverName);
    while(true)
    {
        pollConnectionManager();

        static time_t curtime = time(NULL)/5;

        if(curtime/5 != time(NULL)/5 && selfPeerID)
        {
            printf("Broadcasting tick (ID: %d)\n",selfPeerID);
            char ID=ID_TICK;
            rakPeer->Send(&ID,1,HIGH_PRIORITY,RELIABLE_ORDERED,0,RakNet::UNASSIGNED_SYSTEM_ADDRESS,true);
        }

        curtime = time(NULL);
    }
    deinitConnectionManager();
}

